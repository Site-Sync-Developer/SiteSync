import { Router } from 'express';
import type { Prisma, SnagPriority, SnagStatus } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';
import { canUserWorkOnProject } from '../lib/projectAccess';
import { dispatchPortalWebhook, type PortalWebhookEvent } from '../lib/portalWebhook';
import {
  appendReopenNote,
  canDeleteSnag,
  canManageSnagSignOff,
  emptySnagSummary,
  isSnagPriority,
  isSnagStatus,
  normalizeBeforePhotos,
  snagWebhookData,
  transitionSnag,
  type SnagPortalSource,
} from '../lib/snagLifecycle';

const router = Router();
router.use(authMiddleware);

const snagInclude = {
  project: { select: { id: true, name: true, jobNumber: true, address: true } },
  raisedBy: { select: { id: true, firstName: true, lastName: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true } },
  fixedBy: { select: { id: true, firstName: true, lastName: true } },
  signedOffBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.SnagInclude;

type SnagRecord = Prisma.SnagGetPayload<{ include: typeof snagInclude }>;

type SocketEvent = 'snag:created' | 'snag:updated' | 'snag:fixed' | 'snag:signed_off' | 'snag:reopened';

function queryString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    const trimmed = value[0].trim();
    return trimmed.length ? trimmed : undefined;
  }
  return undefined;
}

function companyScope(req: AuthedRequest): Prisma.SnagWhereInput {
  if (req.userRole === 'superadmin') {
    return req.companyId ? { companyId: req.companyId } : {};
  }
  return { companyId: req.companyId! };
}

function visibilityScope(req: AuthedRequest): Prisma.SnagWhereInput {
  const role = effectiveRole(req);
  if (role === 'admin' || role === 'supervisor' || role === 'superadmin') {
    return companyScope(req);
  }
  const uid = req.userId!;
  return {
    ...companyScope(req),
    OR: [
      { raisedById: uid },
      { assignedToId: uid },
      {
        project: {
          deletedAt: null,
          OR: [
            { assignedStaffId: uid },
            { assignedStaffIds: { has: uid } },
            { supervisorId: uid },
          ],
        },
      },
    ],
  };
}

function sameCompany(req: AuthedRequest, companyId: string): boolean {
  if (req.userRole === 'superadmin' && !req.companyId) return true;
  if (req.userRole === 'superadmin' && req.companyId) return req.companyId === companyId;
  return req.companyId === companyId;
}

function readLimitedText(
  value: unknown,
  max: number,
  field: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: null };
  const text = String(value).trim();
  if (!text) return { ok: true, value: null };
  if (text.length > max) return { ok: false, error: `${field} is too long` };
  return { ok: true, value: text };
}

function readPhotoUrl(
  value: unknown,
  field: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, error: `${field} must be a URL` };
  const url = value.trim();
  if (!url) return { ok: true, value: null };
  if (url.length > 2000) return { ok: false, error: `${field} is too long` };
  return { ok: true, value: url };
}

function readPhotoUrls(value: unknown): { ok: true; urls: string[] } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, urls: [] };
  if (!Array.isArray(value)) return { ok: false, error: 'photo_urls must be a list' };
  const urls: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const url = item.trim();
    if (!url) continue;
    if (url.length > 2000) return { ok: false, error: 'A photo URL is too long' };
    if (!urls.includes(url)) urls.push(url);
    if (urls.length > 12) return { ok: false, error: 'Attach at most 12 photos' };
  }
  return { ok: true, urls };
}

function readDueDate(value: unknown): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, value: null };
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return { ok: false, error: 'due_date is not a valid date' };
  return { ok: true, value: date };
}

function hasOwn(body: Record<string, unknown>, ...keys: string[]): boolean {
  return keys.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}

function rawValue(body: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) return body[key];
  }
  return undefined;
}

async function userInCompany(companyId: string, userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, companyId: true, isActive: true, deletedAt: true },
  });
  if (!user || !user.isActive || user.deletedAt) return false;
  if (user.companyId === companyId) return true;
  const membership = await prisma.companyMembership.findUnique({
    where: { userId_companyId: { userId, companyId } },
    select: { userId: true },
  });
  return Boolean(membership);
}

function emitSnag(req: AuthedRequest, event: SocketEvent, companyId: string, payload: unknown) {
  const io = req.app.get('io') as IoServer | undefined;
  io?.to(`company:${companyId}`).emit(event, payload);
}

function portalSource(row: SnagRecord): SnagPortalSource {
  return {
    id: row.id,
    projectId: row.projectId,
    title: row.title,
    status: row.status,
    priority: row.priority,
    location: row.location,
    description: row.description,
    raisedById: row.raisedById,
    assignedToId: row.assignedToId,
    dueDate: row.dueDate?.toISOString() ?? null,
    beforePhotoUrl: row.beforePhotoUrl,
    afterPhotoUrl: row.afterPhotoUrl,
    photoUrls: row.photoUrls,
    fixedAt: row.fixedAt?.toISOString() ?? null,
    signedOffAt: row.signedOffAt?.toISOString() ?? null,
    fixNotes: row.fixNotes,
    signOffNotes: row.signOffNotes,
  };
}

function publish(req: AuthedRequest, socketEvent: SocketEvent, webhookEvent: PortalWebhookEvent, row: SnagRecord) {
  const payload = S.snag(row);
  emitSnag(req, socketEvent, row.companyId, payload);
  dispatchPortalWebhook(webhookEvent, row.companyId, snagWebhookData(portalSource(row)));
  return payload;
}

async function loadVisible(req: AuthedRequest, id: string): Promise<SnagRecord | null> {
  return prisma.snag.findFirst({
    where: { id, ...visibilityScope(req) },
    include: snagInclude,
  });
}

router.get('/', async (req: AuthedRequest, res) => {
  const projectId = queryString(req.query.project_id) ?? queryString(req.query.projectId);
  const statusRaw = queryString(req.query.status);
  const priorityRaw = queryString(req.query.priority);
  const assignedToId = queryString(req.query.assigned_to_id) ?? queryString(req.query.assignedToId);
  if (statusRaw && !isSnagStatus(statusRaw)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (priorityRaw && !isSnagPriority(priorityRaw)) {
    return res.status(400).json({ error: 'Invalid priority' });
  }

  const summaryWhere: Prisma.SnagWhereInput = {
    ...visibilityScope(req),
    ...(projectId ? { projectId } : {}),
    ...(assignedToId ? { assignedToId } : {}),
    ...(priorityRaw && isSnagPriority(priorityRaw) ? { priority: priorityRaw } : {}),
  };
  const listWhere: Prisma.SnagWhereInput = {
    ...summaryWhere,
    ...(statusRaw && isSnagStatus(statusRaw) ? { status: statusRaw } : {}),
  };

  const [rows, grouped] = await Promise.all([
    prisma.snag.findMany({
      where: listWhere,
      include: snagInclude,
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    prisma.snag.groupBy({
      by: ['status'],
      where: summaryWhere,
      _count: { _all: true },
    }),
  ]);

  const summary = emptySnagSummary();
  for (const row of grouped) {
    const count = row._count._all;
    summary.total += count;
    if (row.status === 'open') summary.open += count;
    else if (row.status === 'in_progress') summary.inProgress += count;
    else if (row.status === 'fixed') summary.fixed += count;
    else summary.signedOff += count;
  }

  res.json({
    snags: rows.map((row) => S.snag(row)),
    summary,
  });
});

router.post('/', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const projectId = queryString(body.project_id) ?? queryString(body.projectId);
  const title = readLimitedText(body.title, 200, 'title');
  if (!title.ok) return res.status(400).json({ error: title.error });
  if (!projectId || !title.value) {
    return res.status(400).json({ error: 'project_id and title are required' });
  }
  const description = readLimitedText(body.description, 8000, 'description');
  const location = readLimitedText(body.location, 300, 'location');
  if (!description.ok) return res.status(400).json({ error: description.error });
  if (!location.ok) return res.status(400).json({ error: location.error });

  const priorityRaw = queryString(body.priority) ?? 'medium';
  if (!isSnagPriority(priorityRaw)) return res.status(400).json({ error: 'Invalid priority' });

  const before = readPhotoUrl(rawValue(body, 'before_photo_url', 'beforePhotoUrl') ?? null, 'before_photo_url');
  const photos = readPhotoUrls(
    hasOwn(body, 'photo_urls', 'photoUrls') ? rawValue(body, 'photo_urls', 'photoUrls') : []
  );
  if (!before.ok) return res.status(400).json({ error: before.error });
  if (!photos.ok) return res.status(400).json({ error: photos.error });
  const normalized = normalizeBeforePhotos(before.value, photos.urls);

  const manager = canManageSnagSignOff(role);
  let assignedToId: string | null = null;
  let dueDate: Date | null = null;
  if (hasOwn(body, 'assigned_to_id', 'assignedToId')) {
    if (!manager) return res.status(403).json({ error: 'Only a manager can assign a snag' });
    const rawAssignee = rawValue(body, 'assigned_to_id', 'assignedToId');
    if (rawAssignee !== null && rawAssignee !== '') {
      if (typeof rawAssignee !== 'string' || !rawAssignee.trim()) {
        return res.status(400).json({ error: 'assigned_to_id is invalid' });
      }
      assignedToId = rawAssignee.trim();
    }
  }
  if (hasOwn(body, 'due_date', 'dueDate')) {
    if (!manager) return res.status(403).json({ error: 'Only a manager can set a due date' });
    const due = readDueDate(rawValue(body, 'due_date', 'dueDate'));
    if (!due.ok) return res.status(400).json({ error: due.error });
    dueDate = due.value;
  }

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt != null) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if (!sameCompany(req, project.companyId)) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if ((role === 'staff' || role === 'supervisor') && !canUserWorkOnProject(req.userId!, project)) {
    return res.status(403).json({ error: 'You can only log a snag on a job assigned to you' });
  }
  if (assignedToId && !(await userInCompany(project.companyId, assignedToId))) {
    return res.status(400).json({ error: 'Assignee is not in this company' });
  }

  const created = await prisma.snag.create({
    data: {
      companyId: project.companyId,
      projectId: project.id,
      title: title.value,
      description: description.value,
      location: location.value,
      priority: priorityRaw as SnagPriority,
      status: 'open',
      beforePhotoUrl: normalized.beforePhotoUrl,
      photoUrls: normalized.photoUrls,
      raisedById: req.userId!,
      assignedToId,
      dueDate,
    },
    include: snagInclude,
  });

  res.status(201).json(publish(req, 'snag:created', 'snag.created', created));
});

router.get('/:id', async (req: AuthedRequest, res) => {
  const row = await loadVisible(req, req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(S.snag(row));
});

router.patch('/:id', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  const existing = await loadVisible(req, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const manager = canManageSnagSignOff(role);
  if (!manager && (existing.status === 'fixed' || existing.status === 'signed_off')) {
    return res.status(403).json({ error: 'This snag is closed. Ask a manager to reopen it.' });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const data: Prisma.SnagUpdateInput = {};

  if (hasOwn(body, 'title')) {
    const title = readLimitedText(body.title, 200, 'title');
    if (!title.ok) return res.status(400).json({ error: title.error });
    if (!title.value) return res.status(400).json({ error: 'title is required' });
    data.title = title.value;
  }
  if (hasOwn(body, 'description')) {
    const description = readLimitedText(body.description, 8000, 'description');
    if (!description.ok) return res.status(400).json({ error: description.error });
    data.description = description.value;
  }
  if (hasOwn(body, 'location')) {
    const location = readLimitedText(body.location, 300, 'location');
    if (!location.ok) return res.status(400).json({ error: location.error });
    data.location = location.value;
  }
  if (hasOwn(body, 'priority')) {
    const priorityRaw = queryString(body.priority);
    if (!priorityRaw || !isSnagPriority(priorityRaw)) return res.status(400).json({ error: 'Invalid priority' });
    data.priority = priorityRaw;
  }
  if (hasOwn(body, 'status')) {
    const statusRaw = queryString(body.status);
    if (!statusRaw || !isSnagStatus(statusRaw)) return res.status(400).json({ error: 'Invalid status' });
    const next = transitionSnag(existing.status, 'patch_status', statusRaw);
    if (!next.ok) return res.status(400).json({ error: next.error });
    data.status = next.status;
  }
  if (hasOwn(body, 'assigned_to_id', 'assignedToId')) {
    if (!manager) return res.status(403).json({ error: 'Only a manager can assign a snag' });
    const rawAssignee = rawValue(body, 'assigned_to_id', 'assignedToId');
    if (rawAssignee === null || rawAssignee === '') {
      if (existing.assignedToId) data.assignedTo = { disconnect: true };
    } else if (typeof rawAssignee === 'string' && rawAssignee.trim()) {
      const assigneeId = rawAssignee.trim();
      if (!(await userInCompany(existing.companyId, assigneeId))) {
        return res.status(400).json({ error: 'Assignee is not in this company' });
      }
      data.assignedTo = { connect: { id: assigneeId } };
    } else {
      return res.status(400).json({ error: 'assigned_to_id is invalid' });
    }
  }
  if (hasOwn(body, 'due_date', 'dueDate')) {
    if (!manager) return res.status(403).json({ error: 'Only a manager can set a due date' });
    const due = readDueDate(rawValue(body, 'due_date', 'dueDate'));
    if (!due.ok) return res.status(400).json({ error: due.error });
    data.dueDate = due.value;
  }

  const photoKeys = hasOwn(body, 'photo_urls', 'photoUrls', 'before_photo_url', 'beforePhotoUrl');
  if (photoKeys) {
    const before = readPhotoUrl(
      hasOwn(body, 'before_photo_url', 'beforePhotoUrl')
        ? rawValue(body, 'before_photo_url', 'beforePhotoUrl')
        : existing.beforePhotoUrl,
      'before_photo_url'
    );
    const photos = readPhotoUrls(
      hasOwn(body, 'photo_urls', 'photoUrls') ? rawValue(body, 'photo_urls', 'photoUrls') : existing.photoUrls
    );
    if (!before.ok) return res.status(400).json({ error: before.error });
    if (!photos.ok) return res.status(400).json({ error: photos.error });
    const normalized = normalizeBeforePhotos(before.value, photos.urls);
    data.beforePhotoUrl = normalized.beforePhotoUrl;
    data.photoUrls = normalized.photoUrls;
  }
  if (hasOwn(body, 'after_photo_url', 'afterPhotoUrl')) {
    if (!manager && existing.status !== 'fixed' && existing.status !== 'in_progress' && existing.status !== 'open') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const after = readPhotoUrl(rawValue(body, 'after_photo_url', 'afterPhotoUrl'), 'after_photo_url');
    if (!after.ok) return res.status(400).json({ error: after.error });
    data.afterPhotoUrl = after.value;
  }

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'No changes to save' });
  }

  const updated = await prisma.snag.update({
    where: { id: existing.id },
    data,
    include: snagInclude,
  });
  res.json(publish(req, 'snag:updated', 'snag.updated', updated));
});

router.post('/:id/fix', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const existing = await loadVisible(req, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const next = transitionSnag(existing.status, 'fix');
  if (!next.ok) return res.status(400).json({ error: next.error });

  const body = (req.body ?? {}) as Record<string, unknown>;
  const notes = readLimitedText(rawValue(body, 'fix_notes', 'fixNotes', 'notes'), 4000, 'fix_notes');
  if (!notes.ok) return res.status(400).json({ error: notes.error });
  const after = readPhotoUrl(rawValue(body, 'after_photo_url', 'afterPhotoUrl') ?? null, 'after_photo_url');
  if (!after.ok) return res.status(400).json({ error: after.error });

  const updated = await prisma.snag.update({
    where: { id: existing.id },
    data: {
      status: next.status as SnagStatus,
      fixedAt: new Date(),
      fixedBy: { connect: { id: req.userId! } },
      fixNotes: hasOwn(body, 'fix_notes', 'fixNotes', 'notes') ? notes.value : existing.fixNotes,
      afterPhotoUrl: hasOwn(body, 'after_photo_url', 'afterPhotoUrl') ? after.value : existing.afterPhotoUrl,
    },
    include: snagInclude,
  });
  res.json(publish(req, 'snag:fixed', 'snag.fixed', updated));
});

router.post('/:id/sign-off', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!canManageSnagSignOff(role)) {
    return res.status(403).json({ error: 'Only a manager can sign off a snag' });
  }
  const existing = await loadVisible(req, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const next = transitionSnag(existing.status, 'sign_off');
  if (!next.ok) return res.status(400).json({ error: next.error });

  const body = (req.body ?? {}) as Record<string, unknown>;
  const notes = readLimitedText(
    rawValue(body, 'sign_off_notes', 'signOffNotes', 'notes'),
    4000,
    'sign_off_notes'
  );
  if (!notes.ok) return res.status(400).json({ error: notes.error });

  const updated = await prisma.snag.update({
    where: { id: existing.id },
    data: {
      status: next.status as SnagStatus,
      signedOffAt: new Date(),
      signedOffBy: { connect: { id: req.userId! } },
      signOffNotes: hasOwn(body, 'sign_off_notes', 'signOffNotes', 'notes') ? notes.value : existing.signOffNotes,
    },
    include: snagInclude,
  });
  res.json(publish(req, 'snag:signed_off', 'snag.signed_off', updated));
});

router.post('/:id/reopen', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!canManageSnagSignOff(role)) {
    return res.status(403).json({ error: 'Only a manager can reopen a snag' });
  }
  const existing = await loadVisible(req, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const next = transitionSnag(existing.status, 'reopen');
  if (!next.ok) return res.status(400).json({ error: next.error });

  const body = (req.body ?? {}) as Record<string, unknown>;
  const reason = readLimitedText(rawValue(body, 'reason', 'notes', 'sign_off_notes'), 4000, 'reason');
  if (!reason.ok) return res.status(400).json({ error: reason.error });

  const updated = await prisma.snag.update({
    where: { id: existing.id },
    data: {
      status: 'open',
      fixedAt: null,
      ...(existing.fixedById ? { fixedBy: { disconnect: true } } : {}),
      signedOffAt: null,
      ...(existing.signedOffById ? { signedOffBy: { disconnect: true } } : {}),
      signOffNotes: appendReopenNote(existing.signOffNotes, reason.value),
    },
    include: snagInclude,
  });
  res.json(publish(req, 'snag:reopened', 'snag.reopened', updated));
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!canDeleteSnag(role)) {
    return res.status(403).json({ error: 'Only an admin can delete a snag' });
  }
  const existing = await prisma.snag.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  await prisma.snag.delete({ where: { id: existing.id } });
  emitSnag(req, 'snag:updated', existing.companyId, {
    id: existing.id,
    company_id: existing.companyId,
    deleted: true,
  });
  dispatchPortalWebhook('snag.updated', existing.companyId, {
    id: existing.id,
    projectId: existing.projectId,
    title: existing.title,
    status: existing.status,
    priority: existing.priority,
    deleted: true,
  });
  res.status(204).end();
});

export default router;
