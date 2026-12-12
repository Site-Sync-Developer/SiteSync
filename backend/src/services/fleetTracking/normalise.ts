import type { LocationSourceName, NormaliseResult, TrackingProviderName } from './types';

const KPH_TO_MPH = 0.621371;
const MAX_PINGS = 200;
const FUTURE_SKEW_MS = 5 * 60 * 1000;

const LIST_KEYS = ['vehicles', 'positions', 'pings', 'events', 'items', 'results', 'data', 'features'];

const SOURCE: Record<TrackingProviderName, LocationSourceName> = {
  quartix: 'quartix',
  ram_tracking: 'ram_tracking',
  generic_webhook: 'webhook',
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') return obj[key];
  }
  const lowered = new Map(Object.entries(obj).map(([key, value]) => [key.toLowerCase(), value]));
  for (const key of keys) {
    const value = lowered.get(key.toLowerCase());
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

export function extractPingRecords(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const record = asRecord(payload);
  if (!record) return [];
  const lowered = new Map(Object.entries(record).map(([key, value]) => [key.toLowerCase(), value]));
  for (const key of LIST_KEYS) {
    const value = lowered.get(key);
    if (Array.isArray(value)) return value;
  }
  return [payload];
}

function finite(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim().replace(/,/g, ''));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function text(value: unknown, max: number): string | null {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function ignition(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
    return null;
  }
  if (typeof value !== 'string') return null;
  const token = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'y'].includes(token)) return true;
  if (['0', 'false', 'no', 'off', 'n'].includes(token)) return false;
  return null;
}

function headingOf(value: unknown): number | null {
  const number = finite(value);
  if (number == null) return null;
  return ((number % 360) + 360) % 360;
}

function clampSpeed(mph: number): number | null {
  if (!Number.isFinite(mph) || mph < 0 || mph > 200) return null;
  return Math.round(mph * 10) / 10;
}

function speedMph(obj: Record<string, unknown>): number | null {
  const kph = finite(pick(obj, ['speedKph', 'speed_kph', 'SpeedKph', 'speedKmH', 'speed_kmh']));
  if (kph != null) return clampSpeed(kph * KPH_TO_MPH);
  const mph = finite(pick(obj, ['speedMph', 'speed_mph', 'SpeedMph']));
  if (mph != null) return clampSpeed(mph);
  const unit = text(pick(obj, ['speedUnit', 'speed_unit', 'SpeedUnit']), 16)?.toLowerCase() ?? '';
  const generic = finite(pick(obj, ['speed', 'Speed']));
  if (generic == null) return null;
  if (unit === 'kph' || unit === 'kmh' || unit === 'km/h') return clampSpeed(generic * KPH_TO_MPH);
  return clampSpeed(generic);
}

function clampFuture(date: Date, now: Date): Date {
  if (date.getTime() > now.getTime() + FUTURE_SKEW_MS) return new Date(now);
  return date;
}

function recordedAt(obj: Record<string, unknown>, now: Date): Date | null {
  const raw = pick(obj, [
    'recordedAt',
    'recorded_at',
    'LastEventDateTime',
    'lastEventDateTime',
    'eventTime',
    'event_time',
    'utc',
    'timestamp',
    'dateTime',
    'datetime',
    'gpsTime',
    'fixTime',
  ]);
  if (raw == null) return new Date(now);
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return null;
    return clampFuture(date, now);
  }
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) return null;
  return clampFuture(date, now);
}

/**
 * Turn a Quartix, RAM Tracking, or generic GPS payload into location pings.
 * Invalid rows are reported and skipped. Speed without a unit is treated as mph.
 */
export function normaliseTrackingPayload(
  provider: TrackingProviderName,
  payload: unknown,
  now: Date = new Date()
): NormaliseResult {
  const records = extractPingRecords(payload);
  const errors: NormaliseResult['errors'] = [];
  const pings: NormaliseResult['pings'] = [];
  if (records.length > MAX_PINGS) {
    errors.push({ index: MAX_PINGS, message: `Truncated to ${MAX_PINGS} pings` });
  }
  records.slice(0, MAX_PINGS).forEach((record, index) => {
    const obj = asRecord(record);
    if (!obj) {
      errors.push({ index, message: 'Ping must be an object' });
      return;
    }
    const latitude = finite(pick(obj, ['latitude', 'lat', 'Latitude', 'Lat']));
    const longitude = finite(pick(obj, ['longitude', 'lng', 'lon', 'long', 'Longitude', 'Lon']));
    if (latitude == null || longitude == null) {
      errors.push({ index, message: 'latitude and longitude are required' });
      return;
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      errors.push({ index, message: 'latitude or longitude is out of range' });
      return;
    }
    const when = recordedAt(obj, now);
    if (!when) {
      errors.push({ index, message: 'recorded time is invalid' });
      return;
    }
    pings.push({
      deviceId: text(
        pick(obj, [
          'deviceId',
          'device_id',
          'trackerDeviceId',
          'tracker_device_id',
          'trackerId',
          'tracker_id',
          'VehicleID',
          'vehicleId',
          'unitId',
          'unit_id',
          'UnitId',
          'imei',
          'IMEI',
        ]),
        64
      ),
      registration: text(
        pick(obj, [
          'registration',
          'RegistrationNumber',
          'registrationNumber',
          'vrn',
          'vrm',
          'VehicleRegistration',
          'vehicleRegistration',
        ]),
        20
      ),
      latitude,
      longitude,
      speedMph: speedMph(obj),
      heading: headingOf(pick(obj, ['heading', 'Heading', 'course', 'bearing', 'direction'])),
      ignitionOn: ignition(pick(obj, ['ignitionOn', 'ignition_on', 'IgnitionOn', 'ignition', 'Ignition'])),
      addressLabel: text(
        pick(obj, ['addressLabel', 'address_label', 'address', 'Address', 'location', 'Location', 'formattedAddress']),
        300
      ),
      recordedAt: when,
      source: SOURCE[provider],
    });
  });
  return { pings, errors };
}

/** Staff-app check-in. Hardware device ids on the body are ignored. */
export function normaliseDriverPing(body: Record<string, unknown>, now: Date = new Date()): NormaliseResult {
  const result = normaliseTrackingPayload(
    'generic_webhook',
    {
      latitude: body.latitude,
      longitude: body.longitude,
      speedMph: body.speed_mph ?? body.speedMph,
      heading: body.heading,
      ignitionOn: body.ignition_on ?? body.ignitionOn,
      addressLabel: body.address_label ?? body.addressLabel,
      recordedAt: body.recorded_at ?? body.recordedAt,
    },
    now
  );
  return {
    ...result,
    pings: result.pings.map((ping) => ({
      ...ping,
      source: 'mobile_gps',
      deviceId: null,
      registration: null,
    })),
  };
}
