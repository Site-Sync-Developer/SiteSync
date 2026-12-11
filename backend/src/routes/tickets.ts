import { Router } from 'express';
import type { Prisma, StaffTicket, User } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole, requireRole } from '../middleware/auth';
import { emitCompanyEvent } from '../lib/companyRealtime';
import { classifyTicket, MS_PER_DAY, type TicketStatus } from '../lib/ticketStatus';
import { runTicketExpiryAlerts } from '../jobs/ticketExpiryAlerts';

const router = Router();
router.use(authMiddleware);

function isManager(req: AuthedRequest) {
  return ['admin', 'supervisor', 'superadmin'].includes(effectiveRole(req));
}

function ioOf(req: AuthedRequest) {
  return req.app.get('io') as IoServer | undefined;
}

type TicketWithUser = StaffTicket & {
  user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>;
};

function ticketJson(ticket: TicketWithUser) {
  const { status, daysUntilExpiry } = classifyTicket(ticket.expiresAt);
  return {
    id: ticket.id,
    company_id: ticket.companyId,
    user_id: ticket.userId,
    user_name: `${ticket.user.firstName} ${ticket.user.lastName}`.trim(),
    user_email: ticket.user.email,
    ticket_type: ticket.ticketType,
    card_number: ticket.cardNumber,
    issuer: ticket.issuer,
    issued_at: ticket.issuedAt ? ticket.issuedAt.toISOString() : null,
    expires_at: ticket.expiresAt.toISOString(),
    photo_url: ticket.photoUrl,
    notes: ticket.notes,
    alert_30d_sent_at: ticket.alert30dSentAt ? ticket.alert30dSentAt.toISOString() : null,
    alert_7d_sent_at: ticket.alert7dSentAt ? ticket.alert7dSentAt.toISOString() : null,
    alert_expired_sent_at: ticket.alertExpiredSentAt ? ticket.alertExpiredSentAt.toISOString() : null,
    created_at: ticket.createdAt.toISOString(),
    updated_at: ticket.updatedAt.toISOString(),
    daysUntilExpiry,
    status,
  };
}

function parseDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return undefined;
  return d;
}

function statusWhere(status: TicketStatus, now: Date): Prisma.DateTimeFilter {
  const in30 = new Date(now.getTime() + 30 * MS_PER_DAY);
  if (status === 'expired') return { lte: now };
  if (status === 'expiring') return { gt: now, lte: in30 };
  return { gt: in30 };
}

async function loadScopedTicket(req: AuthedRequest, id: string) {
  const ticket = await prisma.staffTicket.findUnique({
    where: { id },
    include: { user: { select: { id: true, firstName: true, lastName: true, email: true, companyId: true } } },
  });
  if (!ticket) return null;
  if (req.userRole !== 'superadmin' && ticket.companyId !== req.companyId) return false;
  if (!isManager(req) && ticket.userId !== req.userId) return false;
  return ticket;
}

/** GET /api/tickets?user_id=&status=expiring|expired|valid */
router.get('/', async (req: AuthedRequest, res) => {
  const statusRaw = String(req.query.status ?? '').trim();
  if (statusRaw && !['expiring', 'expired', 'valid'].includes(statusRaw)) {
    return res.status(400).json({ error: 'status must be expiring, expired, or valid' });
  }
  const requestedUserId = String(req.query.user_id ?? req.query.userId ?? '').trim();
  if (!isManager(req) && requestedUserId && requestedUserId !== req.userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const now = new Date();
  const where: Prisma.StaffTicketWhereInput = {};
  if (req.userRole === 'superadmin') {
    if (req.companyId) where.companyId = req.companyId;
  } else {
    where.companyId = req.companyId!;
  }
  if (!isManager(req)) where.userId = req.userId!;
  else if (requestedUserId) where.userId = requestedUserId;
  if (statusRaw) where.expiresAt = statusWhere(statusRaw as TicketStatus, now);

  const rows = await prisma.staffTicket.findMany({
    where,
    include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    orderBy: { expiresAt: 'asc' },
    take: 1000,
  });
  res.json(rows.map(ticketJson));
});

/** POST /api/tickets/check-expiry — admin on-demand run of the 30/7/expired alert job. */
router.post('/check-expiry', requireRole('admin', 'superadmin'), async (req: AuthedRequest, res) => {
  const result = await runTicketExpiryAlerts(prisma, ioOf(req), {
    companyId: req.companyId ?? null,
  });
  res.json({ ok: true, ...result });
});

/** POST /api/tickets — managers add any staff ticket; staff add their own. */
router.post('/', async (req: AuthedRequest, res) => {
  const body = req.body ?? {};
  const requestedUserId = String(body.user_id ?? body.userId ?? '').trim();
  const userId = requestedUserId || req.userId!;
  if (!isManager(req) && userId !== req.userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.deletedAt != null) return res.status(400).json({ error: 'Invalid user' });
  if (req.userRole !== 'superadmin' && target.companyId !== req.companyId) {
    return res.status(400).json({ error: 'Invalid user' });
  }
  if (!target.companyId) return res.status(400).json({ error: 'User has no company' });

  const ticketType = String(body.ticket_type ?? body.ticketType ?? '').trim();
  const expiresAt = parseDate(body.expires_at ?? body.expiresAt);
  if (!ticketType || !expiresAt) {
    return res.status(400).json({ error: 'ticket_type and expires_at required' });
  }
  const issuedAt = parseDate(body.issued_at ?? body.issuedAt);
  if ((body.issued_at ?? body.issuedAt) && issuedAt === undefined) {
    return res.status(400).json({ error: 'issued_at is not a valid date' });
  }

  const created = await prisma.staffTicket.create({
    data: {
      companyId: target.companyId,
      userId: target.id,
      ticketType,
      cardNumber: optionalString(body.card_number ?? body.cardNumber),
      issuer: optionalString(body.issuer),
      issuedAt: issuedAt ?? null,
      expiresAt,
      photoUrl: optionalString(body.photo_url ?? body.photoUrl),
      notes: optionalString(body.notes),
    },
    include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
  });

  emitCompanyEvent(ioOf(req), created.companyId, 'ticket:updated', {
    action: 'created',
    ticket_id: created.id,
    user_id: created.userId,
  });
  res.status(201).json(ticketJson(created));
});

/** PUT /api/tickets/:id — managers edit any company ticket; staff edit their own. */
router.put('/:id', async (req: AuthedRequest, res) => {
  const existing = await loadScopedTicket(req, req.params.id);
  if (existing === null) return res.status(404).json({ error: 'Not found' });
  if (existing === false) return res.status(403).json({ error: 'Forbidden' });

  const body = req.body ?? {};
  const data: Prisma.StaffTicketUpdateInput = {};
  if (body.ticket_type !== undefined || body.ticketType !== undefined) {
    const ticketType = String(body.ticket_type ?? body.ticketType ?? '').trim();
    if (!ticketType) return res.status(400).json({ error: 'ticket_type required' });
    data.ticketType = ticketType;
  }
  if (body.card_number !== undefined || body.cardNumber !== undefined) {
    data.cardNumber = optionalString(body.card_number ?? body.cardNumber);
  }
  if (body.issuer !== undefined) data.issuer = optionalString(body.issuer);
  if (body.photo_url !== undefined || body.photoUrl !== undefined) {
    data.photoUrl = optionalString(body.photo_url ?? body.photoUrl);
  }
  if (body.notes !== undefined) data.notes = optionalString(body.notes);

  if (body.issued_at !== undefined || body.issuedAt !== undefined) {
    const issuedAt = parseDate(body.issued_at ?? body.issuedAt);
    if (issuedAt === undefined) return res.status(400).json({ error: 'issued_at is not a valid date' });
    data.issuedAt = issuedAt;
  }
  if (body.expires_at !== undefined || body.expiresAt !== undefined) {
    const expiresAt = parseDate(body.expires_at ?? body.expiresAt);
    if (!expiresAt) return res.status(400).json({ error: 'expires_at is not a valid date' });
    data.expiresAt = expiresAt;
    if (expiresAt.getTime() !== existing.expiresAt.getTime()) {
      data.alert30dSentAt = null;
      data.alert7dSentAt = null;
      data.alertExpiredSentAt = null;
    }
  }

  if (isManager(req) && (body.user_id || body.userId)) {
    const nextUserId = String(body.user_id ?? body.userId);
    const target = await prisma.user.findUnique({ where: { id: nextUserId } });
    if (!target || target.companyId !== existing.companyId) {
      return res.status(400).json({ error: 'Invalid user' });
    }
    data.user = { connect: { id: target.id } };
  }

  const updated = await prisma.staffTicket.update({
    where: { id: existing.id },
    data,
    include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
  });
  emitCompanyEvent(ioOf(req), updated.companyId, 'ticket:updated', {
    action: 'updated',
    ticket_id: updated.id,
    user_id: updated.userId,
  });
  res.json(ticketJson(updated));
});

/** DELETE /api/tickets/:id — admins and supervisors only. */
router.delete('/:id', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const existing = await loadScopedTicket(req, req.params.id);
  if (existing === null) return res.status(404).json({ error: 'Not found' });
  if (existing === false) return res.status(403).json({ error: 'Forbidden' });

  await prisma.staffTicket.delete({ where: { id: existing.id } });
  emitCompanyEvent(ioOf(req), existing.companyId, 'ticket:updated', {
    action: 'deleted',
    ticket_id: existing.id,
    user_id: existing.userId,
  });
  res.status(204).send();
});

function optionalString(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s ? s : null;
}

export default router;
