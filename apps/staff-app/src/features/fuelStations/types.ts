/** A station returned by the future company fuel-card feed. */
export type FuelStation = {
  id: string;
  name: string;
  brand: string | null;
  address: string;
  latitude: number;
  longitude: number;
  acceptsCompanyFuelCard: boolean;
  /** Network tier once WEX confirms it, for example Esso National or UK Fuels. */
  network: string | null;
};

export type NearbyFuelStationsQuery = {
  latitude: number;
  longitude: number;
  /** Search radius in kilometres. Defaults to {@link DEFAULT_NEARBY_RADIUS_KM} at the client. */
  radiusKm?: number;
};
