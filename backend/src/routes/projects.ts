import { Router } from 'express';
import type { Prisma, UserRole } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';
import { createNotification } from '../lib/createNotification';
import { notifyProjectChange } from '../lib/portalWebhook';
import {
  canAdminMutateProject,
  canViewProject,
  prismaWhereVisibleProjects,
} from '../lib/projectAccess';

const router = Router();
router.use(authMiddleware);

/** Reject bare "lat, lng" strings used as address. */
function isCoordinatesOnlyAddress(addr: string | undefined): boolean {
  if (!addr || !addr.trim()) return false;
  const s = addr.trim();
  return /^-?\d+\.?\d*\s*,\s*-?\d+\.?\d*$/.test(s);
}

/** Returns undefined when the field is absent, null to clear it, otherwise the trimmed job number. */
function parseJobNumber(body: Record<string, unknown>): string | null | undefined {
  const raw = body.job_number !== undefined ? body.job_number : body.jobNumber;
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const s = String(raw).trim();
  return s === '' ? null : s;
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

async function assertProjectAccess(req: AuthedRequest, projectId: string) {
  const p = await prisma.project.findUnique({ where: { id: projectId } });
  if (!p || p.deletedAt != null) return null;
  if (!canViewProject(req, p)) return false;
  return p;
}

async function notifyProjectAssignment(
  req: AuthedRequest,
  params: { projectName: string; staffUserIds?: string[]; supervisorUserId?: string | null }
) {
  const io = req.app.get('io') as IoServer | undefined;
  const actor = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { firstName: true, lastName: true, email: true },
  });
  const actorName =
    `${actor?.firstName ?? ''} ${actor?.lastName ?? ''}`.trim() || actor?.email || 'An admin';

  const targets = new Set<string>();
  (params.staffUserIds ?? []).forEach((id) => targets.add(id));
  if (params.supervisorUserId) targets.add(params.supervisorUserId);
  targets.delete(req.userId!);

  await Promise.all(
    Array.from(targets).map((userId) =>
      createNotification(prisma, io, {
        userId,
        title: 'Project assignment updated',
        body: `${actorName} assigned you to project "${params.projectName}".`,
        type: 'info',
        actionRoute: 'DashboardHome',
      })
    )
  );
}

/** Optional project assignment: user must belong to the same company and have an allowed role. */
async function resolveAssignedUser(
  companyId: string,
  raw: unknown,
  allowedRoles: UserRole[]
): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, id: null };
  }
  const userId = String(raw);
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u || u.companyId !== companyId) {
    return { ok: false, error: 'Invalid user for assignment' };
  }
  if (!allowedRoles.includes(u.role)) {
    const need = allowedRoles.join(' or ');
    return { ok: false, error: `User must have role: ${need}` };
  }
  return { ok: true, id: u.id };
}

/** Reads the requested staff list: `assigned_staff_ids` (array) or legacy single `assigned_staff_id`. undefined = not provided. */
function parseStaffIds(body: Record<string, any>): string[] | undefined {
  const arr = body.assigned_staff_ids ?? body.assignedStaffIds;
  if (Array.isArray(arr)) return Array.from(new Set(arr.map(String).filter(Boolean)));
  const single = body.assigned_staff_id ?? body.assignedStaffId;
  if (single === undefined) return undefined;
  return single === null || single === '' ? [] : [String(single)];
}

async function resolveStaffIds(
  companyId: string,
  ids: string[]
): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  const unique = Array.from(new Set(ids));
  if (unique.length === 0) return { ok: true, ids: [] };
  const users = await prisma.user.findMany({
    where: { id: { in: unique }, companyId },
    select: { id: true, role: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  const out: string[] = [];
  for (const id of unique) {
    const u = byId.get(id);
    if (!u) return { ok: false, error: 'Invalid user for assignment' };
    if (u.role !== 'staff' && u.role !== 'supervisor') {
      return { ok: false, error: 'User must have role: staff or supervisor' };
    }
    out.push(u.id);
  }
  return { ok: true, ids: out };
}

router.get('/', async (req: AuthedRequest, res) => {
  let where: Prisma.ProjectWhereInput = prismaWhereVisibleProjects(req);
  if (req.userRole === 'superadmin') {
    const qUserId = req.query.userId as string | undefined;
    if (qUserId) {
      const u = await prisma.user.findUnique({ where: { id: qUserId } });
      if (!u) {
        where = { id: { in: [] } };
      } else if (u.companyId) {
        where = { companyId: u.companyId, deletedAt: null };
      } else {
        where = { deletedAt: null };
      }
    } else {
      where = { deletedAt: null };
    }
  }
  const qJobNumber = typeof req.query.job_number === 'string' ? req.query.job_number.trim() : '';
  if (qJobNumber) {
    where = { AND: [where, { jobNumber: { equals: qJobNumber, mode: 'insensitive' } }] };
  }
  const list = await prisma.project.findMany({ where, orderBy: { name: 'asc' } });
  res.json(list.map(S.project));
});

router.get('/:id', async (req: AuthedRequest, res) => {
  const p = await assertProjectAccess(req, req.params.id);
  if (p === null) return res.status(404).json({ error: 'Not found' });
  if (p === false) return res.status(403).json({ error: 'Forbidden' });
  res.json(S.project(p));
});

router.post('/', async (req: AuthedRequest, res) => {
  if (!['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const body = req.body ?? {};
  const name = body.name;
  let companyId = body.company_id ?? body.companyId ?? req.companyId;
  const qUserId = req.query.userId as string | undefined;
  const createdByUserId = body.created_by_user_id ?? body.createdByUserId;
  if (!companyId && qUserId) {
    const u = await prisma.user.findUnique({ where: { id: String(qUserId) } });
    companyId = u?.companyId;
  }
  if (!companyId && createdByUserId) {
    const u = await prisma.user.findUnique({ where: { id: String(createdByUserId) } });
    companyId = u?.companyId;
  }
  if (req.userRole !== 'superadmin') {
    companyId = req.companyId;
  }
  if (!name || !companyId) return res.status(400).json({ error: 'name and company required' });

  const address = body.address != null ? String(body.address) : undefined;
  if (isCoordinatesOnlyAddress(address)) {
    return res.status(400).json({ error: 'Address cannot be coordinates only; enter a real address' });
  }

  const photoUrls: string[] = Array.isArray(body.photo_urls)
    ? body.photo_urls.map(String)
    : Array.isArray(body.photoUrls)
      ? body.photoUrls.map(String)
      : [];

  const latitude = body.latitude != null ? Number(body.latitude) : undefined;
  const longitude = body.longitude != null ? Number(body.longitude) : undefined;
  const allowedRadiusMeters =
    body.allowed_radius_meters != null
      ? Number(body.allowed_radius_meters)
      : body.allowedRadiusMeters != null
        ? Number(body.allowedRadiusMeters)
        : undefined;
  const projectType = body.project_type === 'callout' || body.projectType === 'callout' ? 'callout' : 'regular';
  const category = body.category != null ? String(body.category) : undefined;
  const startDate =
    body.start_date != null
      ? new Date(body.start_date)
      : body.startDate != null
        ? new Date(body.startDate)
        : undefined;

  const supervisorRaw = body.supervisor_id ?? body.supervisorId;
  const [sup, stf] = await Promise.all([
    resolveAssignedUser(companyId, supervisorRaw, ['supervisor']),
    resolveStaffIds(companyId, parseStaffIds(body) ?? []),
  ]);
  if (!sup.ok) return res.status(400).json({ error: sup.error });
  if (!stf.ok) return res.status(400).json({ error: stf.error });
  if (sup.id && stf.ids.includes(sup.id)) {
    return res.status(400).json({ error: 'Supervisor and assigned staff must be different users' });
  }

  const jobNumber = parseJobNumber(body);
  let p;
  try {
    p = await prisma.project.create({
    data: {
      name: String(name),
      jobNumber: jobNumber ?? null,
      companyId,
      createdByUserId: req.userId!,
      address: address ?? null,
      latitude: latitude != null && !Number.isNaN(latitude) ? latitude : null,
      longitude: longitude != null && !Number.isNaN(longitude) ? longitude : null,
      ...(allowedRadiusMeters != null &&
        !Number.isNaN(allowedRadiusMeters) &&
        allowedRadiusMeters > 0 && { allowedRadiusMeters }),
      projectType,
      category: category ?? null,
      startDate: startDate && !Number.isNaN(startDate.getTime()) ? startDate : null,
      photoUrls,
      supervisorId: sup.id,
      assignedStaffId: stf.ids[0] ?? null,
      assignedStaffIds: stf.ids,
    },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ error: `A project with job number "${jobNumber}" already exists` });
    }
    throw err;
  }
  notifyProjectChange('project.created', p);
  const [, companyUsers] = await Promise.all([
    notifyProjectAssignment(req, {
      projectName: p.name,
      staffUserIds: p.assignedStaffIds,
      supervisorUserId: p.supervisorId,
    }),
    prisma.user.findMany({
      where: { companyId, isActive: true },
      select: { id: true },
    }),
  ]);
  await prisma.conversation.create({
    data: {
      companyId,
      projectId: p.id,
      type: 'project_group',
      name: p.name,
      participants: { create: companyUsers.map((u) => ({ userId: u.id })) },
    },
  });

  res.status(201).json(S.project(p));
});

router.put('/:id', async (req: AuthedRequest, res) => {
  const existing = await assertProjectAccess(req, req.params.id);
  if (existing === null) return res.status(404).json({ error: 'Not found' });
  if (existing === false) return res.status(403).json({ error: 'Forbidden' });
  if (!['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!canAdminMutateProject(req, existing)) {
    return res.status(403).json({ error: 'Only the admin who created this project can edit it' });
  }
  const body = req.body ?? {};
  const name = body.name;
  const address = body.address != null ? String(body.address) : undefined;
  if (address !== undefined && isCoordinatesOnlyAddress(address)) {
    return res.status(400).json({ error: 'Address cannot be coordinates only; enter a real address' });
  }
  const photoUrls = Array.isArray(body.photo_urls)
    ? body.photo_urls.map(String)
    : Array.isArray(body.photoUrls)
      ? body.photoUrls.map(String)
      : undefined;
  const latitude = body.latitude != null ? Number(body.latitude) : undefined;
  const longitude = body.longitude != null ? Number(body.longitude) : undefined;
  const allowedRadiusMeters =
    body.allowed_radius_meters != null
      ? Number(body.allowed_radius_meters)
      : body.allowedRadiusMeters != null
        ? Number(body.allowedRadiusMeters)
        : undefined;
  const projectType =
    body.project_type === 'callout' || body.projectType === 'callout'
      ? 'callout'
      : body.project_type === 'regular' || body.projectType === 'regular'
        ? 'regular'
        : undefined;
  const category = body.category != null ? String(body.category) : undefined;
  const startDate =
    body.start_date != null
      ? new Date(body.start_date)
      : body.startDate != null
        ? new Date(body.startDate)
        : undefined;

  const companyId = existing.companyId;
  let supervisorIdUpdate: string | null | undefined;
  let assignedStaffIdsUpdate: string[] | undefined;
  const supervisorRequested = body.supervisor_id !== undefined || body.supervisorId !== undefined;
  const requestedStaff = parseStaffIds(body);
  const [sup, stf] = await Promise.all([
    supervisorRequested
      ? resolveAssignedUser(companyId, body.supervisor_id ?? body.supervisorId, ['supervisor'])
      : Promise.resolve(null),
    requestedStaff !== undefined ? resolveStaffIds(companyId, requestedStaff) : Promise.resolve(null),
  ]);
  if (sup && !sup.ok) return res.status(400).json({ error: sup.error });
  if (stf && !stf.ok) return res.status(400).json({ error: stf.error });
  if (sup) supervisorIdUpdate = sup.id;
  if (stf) assignedStaffIdsUpdate = stf.ids;
  const nextSupervisorId =
    supervisorIdUpdate !== undefined ? supervisorIdUpdate : existing.supervisorId;
  const existingStaffIds = Array.from(
    new Set([...(existing.assignedStaffIds ?? []), ...(existing.assignedStaffId ? [existing.assignedStaffId] : [])])
  );
  const nextStaffIds = assignedStaffIdsUpdate !== undefined ? assignedStaffIdsUpdate : existingStaffIds;
  if (nextSupervisorId && nextStaffIds.includes(nextSupervisorId)) {
    return res.status(400).json({ error: 'Supervisor and assigned staff must be different users' });
  }

  const jobNumber = parseJobNumber(body);
  let p;
  try {
    p = await prisma.project.update({
    where: { id: req.params.id },
    data: {
      ...(name != null && { name: String(name) }),
      ...(jobNumber !== undefined && { jobNumber }),
      ...(address !== undefined && { address: address || null }),
      ...(latitude !== undefined && { latitude: Number.isNaN(latitude) ? null : latitude }),
      ...(longitude !== undefined && { longitude: Number.isNaN(longitude) ? null : longitude }),
      ...(allowedRadiusMeters !== undefined &&
        !Number.isNaN(allowedRadiusMeters) &&
        allowedRadiusMeters > 0 && { allowedRadiusMeters }),
      ...(projectType !== undefined && { projectType }),
      ...(category !== undefined && { category: category || null }),
      ...(startDate !== undefined && {
        startDate: startDate && !Number.isNaN(startDate.getTime()) ? startDate : null,
      }),
      ...(photoUrls !== undefined && { photoUrls }),
      ...(supervisorIdUpdate !== undefined && { supervisorId: supervisorIdUpdate }),
      ...(assignedStaffIdsUpdate !== undefined && {
        assignedStaffIds: assignedStaffIdsUpdate,
        assignedStaffId: assignedStaffIdsUpdate[0] ?? null,
      }),
    },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return res.status(409).json({ error: `A project with job number "${jobNumber}" already exists` });
    }
    throw err;
  }
  notifyProjectChange('project.updated', p);
  const addedStaffIds =
    assignedStaffIdsUpdate !== undefined
      ? assignedStaffIdsUpdate.filter((id) => !existingStaffIds.includes(id))
      : [];
  const shouldNotifyStaff = addedStaffIds.length > 0;
  const shouldNotifySupervisor =
    supervisorIdUpdate !== undefined &&
    p.supervisorId != null &&
    p.supervisorId !== existing.supervisorId;
  if (shouldNotifyStaff || shouldNotifySupervisor) {
    await notifyProjectAssignment(req, {
      projectName: p.name,
      staffUserIds: addedStaffIds,
      supervisorUserId: shouldNotifySupervisor ? p.supervisorId : null,
    });
  }

  // Ensure newly assigned users are participants in the project group chat.
  const newAssignees = [
    ...addedStaffIds,
    shouldNotifySupervisor ? p.supervisorId : null,
  ].filter((id): id is string => id != null);

  if (newAssignees.length > 0) {
    const conv = await prisma.conversation.findFirst({
      where: { projectId: p.id, type: 'project_group' },
      select: { id: true, participants: { select: { userId: true } } },
    });
    if (conv) {
      const existing = new Set(conv.participants.map((pt) => pt.userId));
      const toAdd = newAssignees.filter((id) => !existing.has(id));
      if (toAdd.length > 0) {
        await prisma.conversationParticipant.createMany({
          data: toAdd.map((userId) => ({ conversationId: conv.id, userId })),
          skipDuplicates: true,
        });
      }
    }
  }

  res.json(S.project(p));
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  const existing = await assertProjectAccess(req, req.params.id);
  if (existing === null) return res.status(404).json({ error: 'Not found' });
  if (existing === false) return res.status(403).json({ error: 'Forbidden' });
  if (!['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!canAdminMutateProject(req, existing)) {
    return res.status(403).json({ error: 'Only the admin who created this project can delete it' });
  }
  const deleted = await prisma.project.update({
    where: { id: req.params.id },
    data: { deletedAt: new Date() },
  });
  notifyProjectChange('project.updated', deleted);
  res.status(204).send();
});

router.put('/:id/archive', async (req: AuthedRequest, res) => {
  const existing = await assertProjectAccess(req, req.params.id);
  if (existing === null) return res.status(404).json({ error: 'Not found' });
  if (existing === false) return res.status(403).json({ error: 'Forbidden' });
  if (!existing.completed) {
    return res.status(400).json({ error: 'Project must be completed by admin before archiving' });
  }
  const archived = Boolean(req.body?.archived ?? true);
  const p = await prisma.project.update({
    where: { id: req.params.id },
    data: {
      archived,
      archivedAt: archived ? new Date() : null,
    },
  });
  notifyProjectChange('project.updated', p);
  res.json(S.project(p));
});

export default router;
