import type { Server as IoServer } from 'socket.io';
import { publishPortalWebhook } from './portalWebhook';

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
  publishPortalWebhook(payload.event, payload.companyId, payload.data);
}
