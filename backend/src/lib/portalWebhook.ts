import crypto from 'crypto';

export type PortalWebhookEvent = 'variation.created' | 'variation.updated';

function env(name: string): string | undefined {
  const value = process.env[name];
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

/**
 * POST a signed payload to the customer portal. No-ops unless both
 * PORTAL_WEBHOOK_URL and PORTAL_WEBHOOK_SECRET are set. Never throws;
 * a 5s timeout and network errors are logged and discarded.
 */
export function dispatchPortalWebhook(
  event: PortalWebhookEvent,
  companyId: string,
  data: unknown
): void {
  const url = env('PORTAL_WEBHOOK_URL');
  const secret = env('PORTAL_WEBHOOK_SECRET');
  if (!url || !secret) return;

  const body = JSON.stringify({ event, companyId, data });
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  void fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SiteSync-Signature': `sha256=${signature}`,
    },
    body,
    signal: AbortSignal.timeout(5000),
  })
    .then((res) => {
      if (!res.ok) {
        console.error('[portal-webhook] non-OK response', res.status);
      }
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[portal-webhook] delivery failed', message);
    });
}
