import type { Server as IoServer } from 'socket.io';
import { firePortalWebhook } from './portalWebhook';

export type CompanyRealtimeEvent = 'rams:updated' | 'ticket:updated';

/** Push a company-room socket event and, when configured, the matching signed portal webhook. */
export function emitCompanyEvent(
  io: IoServer | undefined,
  companyId: string,
  event: CompanyRealtimeEvent,
  payload: Record<string, unknown>
): void {
  io?.to(`company:${companyId}`).emit(event, payload);
  const webhookEvent = event === 'rams:updated' ? 'rams.updated' : 'ticket.updated';
  void firePortalWebhook(webhookEvent, { company_id: companyId, ...payload });
}
