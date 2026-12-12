import { normaliseTrackingPayload } from './normalise';
import { describeProvider } from './providers';
import type { FleetTrackingAdapter, TrackingProviderName } from './types';

function adapter(provider: TrackingProviderName, label: string): FleetTrackingAdapter {
  return {
    provider,
    label,
    normaliseWebhook(payload, now) {
      return normaliseTrackingPayload(provider, payload, now);
    },
    credentialsConfigured(env = process.env) {
      return describeProvider(provider, env, null).credentialsConfigured;
    },
    notConfiguredMessage(env = process.env) {
      return describeProvider(provider, env, null).message;
    },
  };
}

/** Ready-to-enable tracker adapters. Pull stays a no-op until the provider API key is set. */
export const quartixAdapter = adapter('quartix', 'Quartix');
export const ramTrackingAdapter = adapter('ram_tracking', 'RAM Tracking');
export const genericWebhookAdapter = adapter('generic_webhook', 'Generic GPS webhook');

export const fleetTrackingAdapters: Record<TrackingProviderName, FleetTrackingAdapter> = {
  quartix: quartixAdapter,
  ram_tracking: ramTrackingAdapter,
  generic_webhook: genericWebhookAdapter,
};

export function getFleetTrackingAdapter(provider: TrackingProviderName): FleetTrackingAdapter {
  return fleetTrackingAdapters[provider];
}

export { describeProvider, providerEnv, pullProviderPositions, safeBaseUrl } from './providers';
export { fleetMovement } from './movement';
export { matchPingToVehicle, compactRegistration } from './match';
export { normaliseDriverPing, normaliseTrackingPayload } from './normalise';
export { fleetSignature, hashWebhookSecret, verifyFleetWebhook } from './webhookAuth';
export {
  FLEET_PROVIDERS,
  TRACKING_PROVIDERS,
  isFleetProvider,
  isTrackingProvider,
  parseTrackerProvider,
} from './types';
