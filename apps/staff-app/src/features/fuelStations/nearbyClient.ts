import { axiosInstance } from '@sitesync/shared';
import { buildNearbyFuelStationsPath, nearbyFuelStationsQueryWithDefaults } from './nearbyQuery';
import type { FuelStation, NearbyFuelStationsQuery } from './types';

/**
 * `GET /api/fuel-stations/nearby`.
 *
 * Not used while the finder is WEX e-route. Call this when WEX confirms the
 * network tier and the backend station feed is live — switch
 * `getFuelStationSource()` to `{ mode: 'nearby-api' }` and the screen renders
 * the result of this function.
 */
export async function fetchNearbyFuelStations(
  query: NearbyFuelStationsQuery
): Promise<FuelStation[]> {
  const path = buildNearbyFuelStationsPath(nearbyFuelStationsQueryWithDefaults(query));
  const { data } = await axiosInstance.get<FuelStation[]>(path);
  if (!Array.isArray(data)) {
    throw new Error('Fuel station feed returned an unexpected response.');
  }
  return data;
}
