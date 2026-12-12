export const TRACKER_PROVIDERS = ['none', 'quartix', 'ram_tracking', 'generic_webhook'] as const;
export type TrackerProviderName = (typeof TRACKER_PROVIDERS)[number];

export const TRACKING_PROVIDERS = ['quartix', 'ram_tracking', 'generic_webhook'] as const;
export type TrackingProviderName = (typeof TRACKING_PROVIDERS)[number];

export const FLEET_PROVIDERS = ['quartix', 'ram_tracking', 'generic_webhook', 'wex_esso'] as const;
export type FleetProviderName = (typeof FLEET_PROVIDERS)[number];

export const LOCATION_SOURCES = ['quartix', 'ram_tracking', 'webhook', 'mobile_gps', 'manual'] as const;
export type LocationSourceName = (typeof LOCATION_SOURCES)[number];

export const FUEL_PROVIDERS = ['wex_esso', 'manual', 'csv_import'] as const;
export type FuelProviderName = (typeof FUEL_PROVIDERS)[number];

export interface NormalisedLocationPing {
  deviceId: string | null;
  registration: string | null;
  latitude: number;
  longitude: number;
  speedMph: number | null;
  heading: number | null;
  ignitionOn: boolean | null;
  addressLabel: string | null;
  recordedAt: Date;
  source: LocationSourceName;
}

export interface NormaliseIssue {
  index: number;
  message: string;
}

export interface NormaliseResult {
  pings: NormalisedLocationPing[];
  errors: NormaliseIssue[];
}

export interface FleetTrackingAdapter {
  provider: TrackingProviderName;
  label: string;
  normaliseWebhook(payload: unknown, now?: Date): NormaliseResult;
  credentialsConfigured(env?: NodeJS.ProcessEnv): boolean;
  notConfiguredMessage(env?: NodeJS.ProcessEnv): string;
}

/** `undefined` when the field was omitted, `none` when it should be cleared, or a provider. */
export function parseTrackerProvider(
  value: unknown
): { ok: true; value: TrackerProviderName | undefined } | { ok: false } {
  if (value === undefined) return { ok: true, value: undefined };
  if (value === null || String(value).trim() === '') return { ok: true, value: 'none' };
  const text = String(value).trim().toLowerCase();
  if ((TRACKER_PROVIDERS as readonly string[]).includes(text)) {
    return { ok: true, value: text as TrackerProviderName };
  }
  return { ok: false };
}

export function isFleetProvider(value: string): value is FleetProviderName {
  return (FLEET_PROVIDERS as readonly string[]).includes(value);
}

export function isTrackingProvider(value: string): value is TrackingProviderName {
  return (TRACKING_PROVIDERS as readonly string[]).includes(value);
}
