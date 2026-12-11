import { createHmac } from 'crypto';

export type PortalWebhookEvent = 'material_list.created' | 'material_list.updated';

/**
 * Notify the Staff4dshire Group Portal when portal webhook env vars are set.
 * Non-blocking: never throws, 5s timeout, HMAC-SHA256 of the raw JSON body.
 * Header: X-SiteSync-Signature: sha256=<hex>
 */
export function publishPortalWebhook(
  event: PortalWebhookEvent,
  companyId: string,
  data: unknown
): void {
  const url = process.env.PORTAL_WEBHOOK_URL?.trim();
  const secret = process.env.PORTAL_WEBHOOK_SECRET?.trim();
  if (!url || !secret) return;

  const body = JSON.stringify({ event, companyId, data });
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  void fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-SiteSync-Signature': `sha256=${signature}`,
    },
    body,
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) {
        console.error(`[portal-webhook] ${event} failed with HTTP ${res.status}`);
      }
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[portal-webhook] ${event} failed:`, message);
    })
    .finally(() => clearTimeout(timer));
}
