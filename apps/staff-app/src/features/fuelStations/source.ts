import { WEX_UK_STATION_FINDER_URL } from './constants';

/**
 * `wex-eroute` embeds WEX's official finder.
 * `nearby-api` lists stations from `GET /api/fuel-stations/nearby`.
 */
export type FuelStationSource =
  | { mode: 'wex-eroute'; url: string }
  | { mode: 'nearby-api' };

/**
 * Live source until WEX confirms the exact network (Esso National vs UK Fuels)
 * and a station feed. Change the returned mode to `nearby-api` to use
 * `fetchNearbyFuelStations`.
 */
export function getFuelStationSource(): FuelStationSource {
  return { mode: 'wex-eroute', url: WEX_UK_STATION_FINDER_URL };
}
