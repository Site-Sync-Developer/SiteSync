export interface MatchableVehicle {
  id: string;
  companyId: string;
  registration: string;
  trackerId: string | null;
  trackerDeviceId: string | null;
}

export function compactRegistration(value: string): string {
  return value.trim().replace(/\s+/g, '').toUpperCase();
}

/** Prefer the tracker device id, then the legacy tracker id, then the registration. */
export function matchPingToVehicle<T extends MatchableVehicle>(
  ping: { deviceId: string | null; registration: string | null },
  vehicles: T[]
): T | null {
  const device = ping.deviceId?.trim().toLowerCase();
  if (device) {
    const byDevice = vehicles.find((vehicle) =>
      [vehicle.trackerDeviceId, vehicle.trackerId].some((id) => id?.trim().toLowerCase() === device)
    );
    if (byDevice) return byDevice;
  }
  if (!ping.registration) return null;
  const compact = compactRegistration(ping.registration);
  if (!compact) return null;
  return vehicles.find((vehicle) => compactRegistration(vehicle.registration) === compact) ?? null;
}
