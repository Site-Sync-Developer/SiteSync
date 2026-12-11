import crypto from 'crypto';
import http from 'http';
import https from 'https';

/**
 * Fire-and-forget signed webhook so the admin office portal can follow vehicle-driver changes.
 * No-ops unless both PORTAL_WEBHOOK_URL and PORTAL_WEBHOOK_SECRET are set.
 * Signature header: X-SiteSync-Signature: sha256=<hex hmac of the raw JSON body>.
 */
export function dispatchVehiclePortalWebhook(companyId: string, data: unknown): void {
  const urlRaw = process.env.PORTAL_WEBHOOK_URL?.trim();
  const secret = process.env.PORTAL_WEBHOOK_SECRET?.trim();
  if (!urlRaw || !secret) return;

  let target: URL;
  try {
    target = new URL(urlRaw);
  } catch {
    console.error('Portal vehicle webhook skipped: PORTAL_WEBHOOK_URL is not a valid URL');
    return;
  }

  const body = JSON.stringify({ event: 'vehicle.updated', companyId, data });
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
  const transport = target.protocol === 'https:' ? https : http;

  const req = transport.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || undefined,
      path: `${target.pathname}${target.search}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'X-SiteSync-Signature': `sha256=${signature}`,
      },
      timeout: 5000,
    },
    (res) => {
      res.resume();
      if ((res.statusCode ?? 500) >= 400) {
        console.error(`Portal vehicle webhook responded ${res.statusCode}`);
      }
    }
  );

  req.on('timeout', () => {
    req.destroy();
    console.error('Portal vehicle webhook timed out');
  });
  req.on('error', (err) => {
    console.error('Portal vehicle webhook failed:', err.message);
  });
  req.end(body);
}
