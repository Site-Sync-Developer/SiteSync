import type { FleetProviderName, TrackingProviderName } from './types';

export interface ProviderSecrets {
  apiKey?: string;
  webhookSecret?: string;
  apiBaseUrl?: string;
  pullPath?: string;
}

export type ProviderSyncStatus = 'not_configured' | 'push_only' | 'pending_feed' | 'ready' | 'disabled';

export interface ProviderReadiness {
  provider: FleetProviderName;
  label: string;
  credentialsConfigured: boolean;
  statusLabel: 'Ready to connect' | 'Connected' | 'Disabled' | 'Push only';
  message: string;
  syncStatus: ProviderSyncStatus;
}

const LABELS: Record<FleetProviderName, string> = {
  quartix: 'Quartix',
  ram_tracking: 'RAM Tracking',
  generic_webhook: 'Generic GPS webhook',
  wex_esso: 'WEX / Esso',
};

function filled(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text ? text : undefined;
}

/** API keys and webhook secrets are read from the environment, never from the database. */
export function providerEnv(provider: FleetProviderName, env: NodeJS.ProcessEnv = process.env): ProviderSecrets {
  if (provider === 'quartix') {
    return {
      apiKey: filled(env.QUARTIX_API_KEY),
      webhookSecret: filled(env.QUARTIX_WEBHOOK_SECRET) ?? filled(env.FLEET_WEBHOOK_SECRET),
      apiBaseUrl: filled(env.QUARTIX_API_BASE_URL) ?? 'https://qws.quartix.net/v2',
      pullPath: '/vehicles/live',
    };
  }
  if (provider === 'ram_tracking') {
    return {
      apiKey: filled(env.RAM_TRACKING_API_KEY),
      webhookSecret: filled(env.RAM_TRACKING_WEBHOOK_SECRET) ?? filled(env.FLEET_WEBHOOK_SECRET),
      apiBaseUrl: filled(env.RAM_TRACKING_API_BASE_URL) ?? 'https://api.ramtracking.com/v1',
      pullPath: '/positions',
    };
  }
  if (provider === 'generic_webhook') {
    return {
      apiKey: undefined,
      webhookSecret: filled(env.FLEET_WEBHOOK_SECRET) ?? filled(env.GENERIC_WEBHOOK_SECRET),
      apiBaseUrl: undefined,
      pullPath: undefined,
    };
  }
  return {
    apiKey: filled(env.WEX_ESSO_API_KEY) ?? filled(env.WEX_API_KEY),
    webhookSecret: undefined,
    apiBaseUrl: filled(env.WEX_ESSO_API_BASE_URL),
    pullPath: undefined,
  };
}

function notConfiguredMessage(provider: FleetProviderName): string {
  switch (provider) {
    case 'quartix':
      return 'Ready to connect. Set QUARTIX_API_KEY for live pull, or QUARTIX_WEBHOOK_SECRET to accept Quartix GPS webhooks.';
    case 'ram_tracking':
      return 'Ready to connect. Set RAM_TRACKING_API_KEY for live pull, or RAM_TRACKING_WEBHOOK_SECRET to accept RAM Tracking GPS webhooks.';
    case 'generic_webhook':
      return 'Ready to connect. Set FLEET_WEBHOOK_SECRET, then post GPS pings to /api/fleet/tracking/webhook/generic_webhook.';
    case 'wex_esso':
      return 'Ready to connect. CSV import works now. Set WEX_ESSO_API_KEY when the Esso card feed is available.';
  }
}

/**
 * `row` is the saved company switch. A missing row is not "disabled":
 * credentials can start working as soon as they are present. An explicit
 * enabled=false row is the off switch.
 */
export function describeProvider(
  provider: FleetProviderName,
  env: NodeJS.ProcessEnv,
  row: { enabled: boolean } | null
): ProviderReadiness {
  const secrets = providerEnv(provider, env);
  const credentialsConfigured = Boolean(secrets.apiKey || secrets.webhookSecret);
  const label = LABELS[provider];
  if (!credentialsConfigured) {
    return {
      provider,
      label,
      credentialsConfigured: false,
      statusLabel: 'Ready to connect',
      syncStatus: 'not_configured',
      message: notConfiguredMessage(provider),
    };
  }
  if (row && row.enabled === false) {
    return {
      provider,
      label,
      credentialsConfigured: true,
      statusLabel: 'Disabled',
      syncStatus: 'disabled',
      message: `${label} credentials are set, and the integration is switched off.`,
    };
  }
  if (provider === 'generic_webhook') {
    return {
      provider,
      label,
      credentialsConfigured: true,
      statusLabel: 'Push only',
      syncStatus: 'push_only',
      message: 'Generic GPS is push-only. Send pings to POST /api/fleet/tracking/webhook/generic_webhook.',
    };
  }
  if (provider === 'wex_esso') {
    return {
      provider,
      label,
      credentialsConfigured: true,
      statusLabel: 'Connected',
      syncStatus: 'pending_feed',
      message:
        'WEX_ESSO_API_KEY is set. Transaction pull stays off until the Esso feed endpoint is confirmed. CSV import is available now.',
    };
  }
  if (!secrets.apiKey) {
    const keyName = provider === 'quartix' ? 'QUARTIX_API_KEY' : 'RAM_TRACKING_API_KEY';
    return {
      provider,
      label,
      credentialsConfigured: true,
      statusLabel: 'Push only',
      syncStatus: 'push_only',
      message: `${label} webhook secret is set. Live pull needs ${keyName}. GPS pings can already arrive on the webhook.`,
    };
  }
  return {
    provider,
    label,
    credentialsConfigured: true,
    statusLabel: 'Connected',
    syncStatus: 'ready',
    message: `${label} is ready to pull live positions.`,
  };
}

export function safeBaseUrl(value: string | null | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    url.search = '';
    url.username = '';
    url.password = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

export async function pullProviderPositions(
  provider: Extract<TrackingProviderName, 'quartix' | 'ram_tracking'>,
  env: NodeJS.ProcessEnv,
  apiBaseUrl: string | null | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; payload: unknown } | { ok: false; message: string }> {
  const secrets = providerEnv(provider, env);
  const label = LABELS[provider];
  if (!secrets.apiKey || !secrets.pullPath) {
    return { ok: false, message: notConfiguredMessage(provider) };
  }
  const base = safeBaseUrl(apiBaseUrl) ?? safeBaseUrl(secrets.apiBaseUrl);
  if (!base) return { ok: false, message: `${label} API base URL is not configured.` };
  try {
    const response = await fetchImpl(`${base}${secrets.pullPath}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${secrets.apiKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return { ok: false, message: `${label} returned HTTP ${response.status}.` };
    }
    const payload: unknown = await response.json();
    return { ok: true, payload };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Provider request failed';
    return { ok: false, message: message.slice(0, 300) };
  }
}
