import crypto from 'crypto';
import type { Server as IoServer } from 'socket.io';

export type PlantLogSyncPayload = {
  event: 'plant_log.updated';
  companyId: string;
  data: unknown;
};

/**
 * Tell connected clients in the company room, and the optional portal webhook,
 * that a plant log changed. The webhook is fire-and-forget (5s timeout).
 */
export function publishPlantLogUpdate(io: IoServer | undefined, payload: PlantLogSyncPayload): void {
  io?.to(`company:${payload.companyId}`).emit('plant_log:updated', payload);
  firePlantLogWebhook(payload);
}

export function firePlantLogWebhook(payload: PlantLogSyncPayload): void {
  const url = process.env.PORTAL_WEBHOOK_URL?.trim();
  const secret = process.env.PORTAL_WEBHOOK_SECRET?.trim();
  if (!url || !secret) return;

  const body = JSON.stringify(payload);
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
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
        console.warn(`[plant-log webhook] ${res.status} from portal`);
      }
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[plant-log webhook]', message);
    })
    .finally(() => clearTimeout(timer));
}
