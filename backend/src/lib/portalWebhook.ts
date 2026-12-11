import crypto from 'crypto';

/**
 * Optional signed webhook for the customer portal.
 * No-ops unless both PORTAL_WEBHOOK_URL and PORTAL_WEBHOOK_SECRET are set.
 * Signature is hex HMAC-SHA256 of the raw JSON body (header X-SiteSync-Signature).
 */
export async function firePortalWebhook(event: string, data: unknown): Promise<void> {
  const url = process.env.PORTAL_WEBHOOK_URL?.trim();
  const secret = process.env.PORTAL_WEBHOOK_SECRET?.trim();
  if (!url || !secret) return;

  const body = JSON.stringify({
    event,
    data,
    sent_at: new Date().toISOString(),
  });
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SiteSync-Event': event,
        'X-SiteSync-Signature': signature,
      },
      body,
    });
    if (!res.ok) {
      console.warn(`[portal-webhook] ${event} responded ${res.status}`);
    }
  } catch (e) {
    console.warn(`[portal-webhook] ${event} failed`, (e as Error).message);
  }
}
