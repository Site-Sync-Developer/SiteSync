import { maskFuelCard } from '../fleetFuel/card';
import { TRACKER_PROVIDERS, type TrackerProviderName } from '../fleetTracking/types';

export interface ValidatedBulkVehicle {
  index: number;
  registration: string;
  make: string | null | undefined;
  model: string | null | undefined;
  companyName: string | null;
  trackerProvider: TrackerProviderName | undefined;
  trackerDeviceId: string | null | undefined;
  fuelCardNumber: string | null | undefined;
  assignedDriverEmail: string | null | undefined;
}

export interface BulkImportIssue {
  index: number;
  message: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function read(row: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined) return row[key];
  }
  return undefined;
}

export function normalizeRegistration(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

/** `undefined` when omitted, `null` when blank, otherwise a trimmed string. */
function optionalField(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, max);
}

function rowsOf(input: unknown): unknown[] | null {
  if (Array.isArray(input)) return input;
  const record = asRecord(input);
  if (record && Array.isArray(record.vehicles)) return record.vehicles as unknown[];
  return null;
}

export function validateBulkVehicleImport(
  input: unknown,
  opts?: { expectedCompanyName?: string | null }
): { vehicles: ValidatedBulkVehicle[]; errors: BulkImportIssue[] } {
  const rows = rowsOf(input);
  if (!rows) return { vehicles: [], errors: [{ index: -1, message: 'Provide a vehicles array' }] };
  if (rows.length === 0) return { vehicles: [], errors: [{ index: -1, message: 'vehicles must not be empty' }] };
  if (rows.length > 100) {
    return { vehicles: [], errors: [{ index: -1, message: 'vehicles is limited to 100 rows' }] };
  }

  const expected = opts?.expectedCompanyName?.trim().toLowerCase() || null;
  const seen = new Set<string>();
  const vehicles: ValidatedBulkVehicle[] = [];
  const errors: BulkImportIssue[] = [];

  rows.forEach((entry, index) => {
    const row = asRecord(entry);
    if (!row) {
      errors.push({ index, message: 'Vehicle must be an object' });
      return;
    }
    const registration = normalizeRegistration(read(row, 'registration'));
    if (!registration) {
      errors.push({ index, message: 'registration is required' });
      return;
    }
    if (registration.length > 20) {
      errors.push({ index, message: 'registration is too long' });
      return;
    }
    const compact = registration.replace(/\s/g, '');
    if (seen.has(compact)) {
      errors.push({ index, message: `Duplicate registration ${registration}` });
      return;
    }
    seen.add(compact);

    const companyRaw = read(row, 'companyName', 'company_name');
    const companyName =
      companyRaw == null || String(companyRaw).trim() === '' ? null : String(companyRaw).trim().slice(0, 120);
    if (expected && companyName && companyName.toLowerCase() !== expected) {
      errors.push({ index, message: 'companyName does not match the active company' });
      return;
    }

    const providerRaw = read(row, 'trackerProvider', 'tracker_provider');
    let trackerProvider: TrackerProviderName | undefined;
    if (providerRaw != null && String(providerRaw).trim() !== '') {
      const provider = String(providerRaw).trim().toLowerCase();
      if (!(TRACKER_PROVIDERS as readonly string[]).includes(provider)) {
        errors.push({
          index,
          message: 'trackerProvider must be none, quartix, ram_tracking, or generic_webhook',
        });
        return;
      }
      trackerProvider = provider as TrackerProviderName;
    }

    const emailRaw = optionalField(read(row, 'assignedDriverEmail', 'assigned_driver_email'), 200);
    let assignedDriverEmail: string | null | undefined = emailRaw;
    if (typeof emailRaw === 'string') {
      const email = emailRaw.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ index, message: 'assignedDriverEmail is invalid' });
        return;
      }
      assignedDriverEmail = email;
    }

    const card = optionalField(read(row, 'fuelCardNumber', 'fuel_card_number', 'fuelCard'), 64);
    vehicles.push({
      index,
      registration,
      make: optionalField(read(row, 'make'), 80),
      model: optionalField(read(row, 'model'), 80),
      companyName,
      trackerProvider,
      trackerDeviceId: optionalField(read(row, 'trackerDeviceId', 'tracker_device_id'), 64),
      fuelCardNumber: typeof card === 'string' ? maskFuelCard(card) : card,
      assignedDriverEmail,
    });
  });

  return { vehicles, errors };
}
