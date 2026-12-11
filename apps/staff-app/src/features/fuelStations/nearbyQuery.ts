import type { NearbyFuelStationsQuery } from './types';

/** Used when the caller does not pass a radius. */
export const DEFAULT_NEARBY_RADIUS_KM = 25;

/**
 * Path relative to the API base (`/api`), so the full route is
 * `GET /api/fuel-stations/nearby`.
 */
export function buildNearbyFuelStationsPath(query: NearbyFuelStationsQuery): string {
  if (!Number.isFinite(query.latitude) || query.latitude < -90 || query.latitude > 90) {
    throw new RangeError('latitude must be a number between -90 and 90');
  }
  if (!Number.isFinite(query.longitude) || query.longitude < -180 || query.longitude > 180) {
    throw new RangeError('longitude must be a number between -180 and 180');
  }

  const params = new URLSearchParams({
    lat: String(query.latitude),
    lng: String(query.longitude),
  });

  if (query.radiusKm != null) {
    if (!Number.isFinite(query.radiusKm) || query.radiusKm <= 0) {
      throw new RangeError('radiusKm must be a positive number');
    }
    params.set('radiusKm', String(query.radiusKm));
  }

  return `/fuel-stations/nearby?${params.toString()}`;
}

export function nearbyFuelStationsQueryWithDefaults(
  query: NearbyFuelStationsQuery
): NearbyFuelStationsQuery {
  return {
    ...query,
    radiusKm: query.radiusKm ?? DEFAULT_NEARBY_RADIUS_KM,
  };
}
