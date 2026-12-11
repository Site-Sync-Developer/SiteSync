import type { PrismaClient, StaffTicket, User } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { createNotification } from '../lib/createNotification';
import { emitCompanyEvent } from '../lib/companyRealtime';
import { sendMail } from '../lib/mail';
import { classifyTicket, MS_PER_DAY } from '../lib/ticketStatus';

type Band = '30d' | '7d' | 'expired';

type TicketWithUser = StaffTicket & { user: User };

export type TicketExpiryRunResult = {
  checked: number;
  alerts: number;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bandFor(ticket: StaffTicket, now: Date): Band | null {
  const ms = ticket.expiresAt.getTime() - now.getTime();
  if (ms <= 0) return ticket.alertExpiredSentAt ? null : 'expired';
  if (ms <= 7 * MS_PER_DAY) return ticket.alert7dSentAt ? null : '7d';
  if (ms <= 30 * MS_PER_DAY) return ticket.alert30dSentAt ? null : '30d';
  return null;
}

function claimData(band: Band, now: Date, ticket: StaffTicket) {
  const data: {
    alert30dSentAt?: Date;
    alert7dSentAt?: Date;
    alertExpiredSentAt?: Date;
  } = {};
  if (!ticket.alert30dSentAt) data.alert30dSentAt = now;
  if ((band === '7d' || band === 'expired') && !ticket.alert7dSentAt) data.alert7dSentAt = now;
  if (band === 'expired') data.alertExpiredSentAt = now;
  return data;
}

function claimWhere(band: Band) {
  if (band === 'expired') return { alertExpiredSentAt: null };
  if (band === '7d') return { alert7dSentAt: null };
  return { alert30dSentAt: null };
}

async function companyManagers(prisma: PrismaClient, companyId: string): Promise<User[]> {
  return prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [
        { companyId, role: { in: ['admin', 'supervisor'] } },
        { memberships: { some: { companyId, role: { in: ['admin', 'supervisor'] } } } },
      ],
    },
  });
}

async function notifyRecipient(
  prisma: PrismaClient,
  io: IoServer | undefined,
  recipient: User,
  ticket: TicketWithUser,
  band: Band
) {
  const workerName = `${ticket.user.firstName} ${ticket.user.lastName}`.trim() || ticket.user.email;
  const when = ticket.expiresAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const { daysUntilExpiry } = classifyTicket(ticket.expiresAt);
  const card = ticket.cardNumber ? ` (${ticket.cardNumber})` : '';
  const own = recipient.id === ticket.userId;
  const subjectWho = own ? 'Your' : `${workerName}'s`;

  let title: string;
  let detail: string;
  if (band === 'expired') {
    title = `${ticket.ticketType} expired`;
    detail = `${subjectWho} ${ticket.ticketType}${card} expired on ${when}.`;
  } else if (band === '7d') {
    title = `${ticket.ticketType} expires within 7 days`;
    detail = `${subjectWho} ${ticket.ticketType}${card} expires on ${when} (${Math.max(daysUntilExpiry, 0)} day(s) left).`;
  } else {
    title = `${ticket.ticketType} expires within 30 days`;
    detail = `${subjectWho} ${ticket.ticketType}${card} expires on ${when} (${daysUntilExpiry} day(s) left).`;
  }

  const actionRoute = recipient.role === 'staff' ? 'MyTickets' : 'Tickets';
  await createNotification(prisma, io, {
    userId: recipient.id,
    title,
    body: detail,
    type: band === 'expired' ? 'alert' : 'warning',
    actionRoute,
    actionParams: { ticketId: ticket.id },
  });

  if (!recipient.email) return;
  const html = `<p>${escapeHtml(detail)}</p><p>Open SiteSync to review tickets and licences.</p>`;
  await sendMail({
    to: recipient.email,
    subject: title,
    text: detail,
    html,
  });
}

/**
 * Send 30-day, 7-day, and expired alerts once each.
 * Claiming the sent-at column first keeps overlapping runs from double-sending.
 */
export async function runTicketExpiryAlerts(
  prisma: PrismaClient,
  io: IoServer | undefined,
  options?: { companyId?: string | null }
): Promise<TicketExpiryRunResult> {
  const now = new Date();
  const horizon = new Date(now.getTime() + 30 * MS_PER_DAY);
  const seven = new Date(now.getTime() + 7 * MS_PER_DAY);
  const companyId = options?.companyId ?? undefined;

  const tickets = await prisma.staffTicket.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      expiresAt: { lte: horizon },
      OR: [
        { expiresAt: { lte: now }, alertExpiredSentAt: null },
        { expiresAt: { gt: now, lte: seven }, alert7dSentAt: null },
        { expiresAt: { gt: seven, lte: horizon }, alert30dSentAt: null },
      ],
    },
    include: { user: true },
  });

  const managersByCompany = new Map<string, User[]>();
  let alerts = 0;

  for (const ticket of tickets) {
    const band = bandFor(ticket, now);
    if (!band) continue;

    const claimed = await prisma.staffTicket.updateMany({
      where: { id: ticket.id, ...claimWhere(band) },
      data: claimData(band, now, ticket),
    });
    if (claimed.count !== 1) continue;

    let managers = managersByCompany.get(ticket.companyId);
    if (!managers) {
      managers = await companyManagers(prisma, ticket.companyId);
      managersByCompany.set(ticket.companyId, managers);
    }

    const recipients = new Map<string, User>();
    if (ticket.user.isActive && ticket.user.deletedAt == null) {
      recipients.set(ticket.user.id, ticket.user);
    }
    for (const manager of managers) recipients.set(manager.id, manager);

    let delivered = 0;
    for (const recipient of recipients.values()) {
      try {
        await notifyRecipient(prisma, io, recipient, ticket, band);
        delivered += 1;
      } catch (e) {
        console.error('[ticket-expiry] notify failed', recipient.id, (e as Error).message);
      }
    }
    if (recipients.size > 0 && delivered === 0) {
      await prisma.staffTicket.update({
        where: { id: ticket.id },
        data: {
          alert30dSentAt: ticket.alert30dSentAt,
          alert7dSentAt: ticket.alert7dSentAt,
          alertExpiredSentAt: ticket.alertExpiredSentAt,
        },
      });
      continue;
    }

    emitCompanyEvent(io, ticket.companyId, 'ticket:updated', {
      action: 'alert',
      ticket_id: ticket.id,
      user_id: ticket.userId,
      band,
    });
    alerts += 1;
  }

  if (alerts) {
    console.log(`[ticket-expiry] sent ${alerts} alert(s) across ${tickets.length} candidate ticket(s)`);
  }
  return { checked: tickets.length, alerts };
}

/** Non-blocking startup run, then once a day. Set TICKET_EXPIRY_JOB=false to disable. */
export function startTicketExpiryAlertJob(prisma: PrismaClient, io: IoServer | undefined): void {
  if (process.env.TICKET_EXPIRY_JOB === 'false') {
    console.log('[ticket-expiry] disabled via TICKET_EXPIRY_JOB=false');
    return;
  }
  const intervalMs = Number(process.env.TICKET_EXPIRY_INTERVAL_MS) || 24 * 60 * 60 * 1000;
  let running = false;

  const run = () => {
    if (running) return;
    running = true;
    void runTicketExpiryAlerts(prisma, io)
      .catch((e) => console.error('[ticket-expiry]', (e as Error).message))
      .finally(() => {
        running = false;
      });
  };

  setTimeout(run, 0);
  setInterval(run, intervalMs);
}
