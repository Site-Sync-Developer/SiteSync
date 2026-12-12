export const FLEET_ONLINE_WINDOW_MS = 20 * 60 * 1000;
export const FLEET_MOVING_SPEED_MPH = 3;

export type FleetMovement = 'moving' | 'parked' | 'offline';

export function fleetMovement(input: {
  lastLocationAt: Date | null;
  lastSpeedMph: number | null;
  ignitionOn: boolean | null;
  now?: Date;
}): FleetMovement {
  if (!input.lastLocationAt) return 'offline';
  const now = input.now ?? new Date();
  const age = now.getTime() - input.lastLocationAt.getTime();
  if (age > FLEET_ONLINE_WINDOW_MS) return 'offline';
  const speed = input.lastSpeedMph ?? 0;
  if (speed >= FLEET_MOVING_SPEED_MPH) return 'moving';
  if (input.ignitionOn === true && speed >= 1) return 'moving';
  return 'parked';
}
