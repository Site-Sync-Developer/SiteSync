import { Router } from 'express';
import type { Server as IoServer } from 'socket.io';
import type { PlantLogStatus, PlantOwnership, Prisma, Project } from '@prisma/client';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';
import { canUserWorkOnProject } from '../lib/projectAccess';
import { createNotification } from '../lib/createNotification';
import { sendMail } from '../lib/mail';
import { publishPlantLogUpdate } from '../lib/plantLogSync';
import { runPlantFridayOffHireReminders } from '../jobs/plantFridayOffHireReminder';

const router = Router();
router.use(authMiddleware);

const RESPONSIBLE_KEYS = [
  'hire_responsible_user_id',
  'hireResponsibleUserId',
  'responsible_user_id',
  'responsibleUserId',
];

const OWNERSHIPS = new Set<PlantOwnership>(['owned', 'hired']);
const STATUSES = new Set<PlantLogStatus>(['on_site', 'off_hire_requested', 'off_hired', 'returned']);
const PLANT_INCLUDE = {
  project: { select: { name: true, jobNumber: true } },
  responsibleUser: { select: { firstName: true, lastName: true } },
} satisfies Prisma.PlantLogInclude;

type Body = Record<string, unknown>;

function bodyOf(req: AuthedRequest): Body {
  const raw = req.body;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Body;
  return {};
}

function hasKey(body: Body, ...keys: string[]): boolean {
  return keys.some((key) => Object.prototype.hasOwnProperty.call(body, key));
}

function rawValue(body: Body, ...keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) return body[key];
  }
  return undefined;
}

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

type Field<T> =
  | { present: false }
  | { present: true; invalid: true }
  | { present: true; invalid: false; value: T };

function isInvalid<T>(field: Field<T>): field is { present: true; invalid: true } {
  return field.present && field.invalid;
}

function parseOptionalString(body: Body, keys: string[], max: number): Field<string | null> {
  if (!hasKey(body, ...keys)) return { present: false };
  const raw = rawValue(body, ...keys);
  if (raw === null || raw === '') return { present: true, invalid: false, value: null };
  if (typeof raw !== 'string' && typeof raw !== 'number') return { present: true, invalid: true };
  const text = clip(String(raw), max);
  return { present: true, invalid: false, value: text.length ? text : null };
}

function parseOptionalDate(body: Body, keys: string[]): Field<Date | null> {
  if (!hasKey(body, ...keys)) return { present: false };
  const raw = rawValue(body, ...keys);
  if (raw === null || raw === '') return { present: true, invalid: false, value: null };
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) return { present: true, invalid: true };
  return { present: true, invalid: false, value: date };
}

function parseQuantity(body: Body): Field<number> {
  if (!hasKey(body, 'quantity')) return { present: false };
  const raw = body.quantity;
  if (typeof raw === 'string' && raw.trim() === '') return { present: true, invalid: true };
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 9999) return { present: true, invalid: true };
  return { present: true, invalid: false, value: n };
}

function parseRate(body: Body): Field<number | null> {
  if (!hasKey(body, 'daily_rate', 'dailyRate')) return { present: false };
  const raw = rawValue(body, 'daily_rate', 'dailyRate');
  if (raw === null || raw === '') return { present: true, invalid: false, value: null };
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return { present: true, invalid: true };
  return { present: true, invalid: false, value: n };
}

function parseEnum<T extends string>(body: Body, keys: string[], allowed: Set<T>): Field<T> {
  if (!hasKey(body, ...keys)) return { present: false };
  const raw = String(rawValue(body, ...keys) ?? '').trim();
  if (!allowed.has(raw as T)) return { present: true, invalid: true };
  return { present: true, invalid: false, value: raw as T };
}

function assignedProjectWhere(userId: string): Prisma.ProjectWhereInput {
  return {
    deletedAt: null,
    OR: [
      { supervisorId: userId },
      { assignedStaffId: userId },
      { assignedStaffIds: { has: userId } },
    ],
  };
}

function sameCompany(req: AuthedRequest, companyId: string): boolean {
  if (req.userRole === 'superadmin' && !req.companyId) return true;
  return req.companyId === companyId;
}

function canManagePlant(req: AuthedRequest, project: Project): boolean {
  if (!sameCompany(req, project.companyId) || project.deletedAt) return false;
  const role = effectiveRole(req);
  if (role === 'superadmin' || role === 'admin' || role === 'supervisor') return true;
  if (role === 'staff') return canUserWorkOnProject(req.userId!, project);
  return false;
}

function publish(req: AuthedRequest, companyId: string, data: unknown) {
  const io = req.app.get('io') as IoServer | undefined;
  publishPlantLogUpdate(io, { event: 'plant_log.updated', companyId, data });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadLog(id: string) {
  return prisma.plantLog.findUnique({
    where: { id },
    include: {
      ...PLANT_INCLUDE,
      project: true,
      loggedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      responsibleUser: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });
}

async function companyManagers(companyId: string) {
  const memberships = await prisma.companyMembership.findMany({
    where: { companyId, role: { in: ['admin', 'supervisor'] } },
    select: { userId: true },
  });
  const memberIds = memberships.map((m) => m.userId);
  return prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [
        { companyId, role: { in: ['admin', 'supervisor'] } },
        ...(memberIds.length ? [{ id: { in: memberIds } }] : []),
      ],
    },
    select: { id: true, email: true, firstName: true },
  });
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

router.get('/', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  const projectId = String(req.query.project_id ?? req.query.projectId ?? '').trim();
  const statusRaw = String(req.query.status ?? '').trim();
  const ownershipRaw = String(req.query.ownership ?? '').trim();
  if (statusRaw && !STATUSES.has(statusRaw as PlantLogStatus)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (ownershipRaw && !OWNERSHIPS.has(ownershipRaw as PlantOwnership)) {
    return res.status(400).json({ error: 'Invalid ownership' });
  }

  const companyScope: Prisma.PlantLogWhereInput =
    req.userRole === 'superadmin' && !req.companyId ? {} : { companyId: req.companyId! };

  const visibility: Prisma.PlantLogWhereInput =
    role === 'staff'
      ? { project: assignedProjectWhere(req.userId!) }
      : { project: { deletedAt: null } };

  const list = await prisma.plantLog.findMany({
    where: {
      AND: [
        companyScope,
        visibility,
        projectId ? { projectId } : {},
        statusRaw ? { status: statusRaw as PlantLogStatus } : {},
        ownershipRaw ? { ownership: ownershipRaw as PlantOwnership } : {},
      ],
    },
    include: PLANT_INCLUDE,
    orderBy: [{ onSiteAt: 'desc' }, { createdAt: 'desc' }],
    take: 500,
  });
  res.json(list.map(S.plantLog));
});

router.post('/friday-reminder', async (req: AuthedRequest, res) => {
  if (!['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Only an admin can send the Friday off-hire reminder' });
  }
  const io = req.app.get('io') as IoServer | undefined;
  const companyId = req.userRole === 'superadmin' && !req.companyId ? undefined : req.companyId;
  if (!companyId && req.userRole !== 'superadmin') {
    return res.status(400).json({ error: 'Company is required' });
  }
  const result = await runPlantFridayOffHireReminders(prisma, io, {
    ignoreSchedule: true,
    companyId,
  });
  res.json({ ok: true, reminded: result.reminded, companies: result.companies });
});

router.post('/', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const body = bodyOf(req);
  const projectId = String(rawValue(body, 'project_id', 'projectId') ?? '').trim();
  const nameRaw = parseOptionalString(body, ['name'], 200);
  if (!projectId || isInvalid(nameRaw) || !nameRaw.present || !nameRaw.value) {
    return res.status(400).json({ error: 'project_id and name are required' });
  }
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt) return res.status(400).json({ error: 'Invalid project' });
  if (!canManagePlant(req, project)) return res.status(403).json({ error: 'Forbidden' });

  const category = parseOptionalString(body, ['category'], 120);
  const asset = parseOptionalString(body, ['asset_tag_or_serial', 'assetTagOrSerial'], 200);
  const supplier = parseOptionalString(body, ['supplier_name', 'supplierName'], 200);
  const hireRef = parseOptionalString(body, ['hire_reference', 'hireReference'], 200);
  const notes = parseOptionalString(body, ['notes'], 4000);
  const ownership = parseEnum(body, ['ownership'], OWNERSHIPS);
  const quantity = parseQuantity(body);
  const dailyRate = parseRate(body);
  const onSiteAt = parseOptionalDate(body, ['on_site_at', 'onSiteAt']);
  const expectedOffHireAt = parseOptionalDate(body, ['expected_off_hire_at', 'expectedOffHireAt']);
  if (
    isInvalid(category) ||
    isInvalid(asset) ||
    isInvalid(supplier) ||
    isInvalid(hireRef) ||
    isInvalid(notes) ||
    isInvalid(ownership) ||
    isInvalid(quantity) ||
    isInvalid(dailyRate) ||
    isInvalid(onSiteAt) ||
    isInvalid(expectedOffHireAt)
  ) {
    return res.status(400).json({ error: 'Invalid plant details' });
  }

  let responsibleUserId: string | null = null;
  if (hasKey(body, ...RESPONSIBLE_KEYS)) {
    const raw = rawValue(body, ...RESPONSIBLE_KEYS);
    if (raw === null || raw === '') responsibleUserId = null;
    else {
      const id = String(raw).trim();
      if (!id || !(await userInCompany(project.companyId, id))) {
        return res.status(400).json({ error: 'Invalid responsible user' });
      }
      responsibleUserId = id;
    }
  }
  const nextOwnership = ownership.present ? ownership.value : 'hired';
  if (nextOwnership === 'hired' && !responsibleUserId) {
    return res.status(400).json({ error: 'Choose who is responsible for the hire' });
  }

  const created = await prisma.plantLog.create({
    data: {
      companyId: project.companyId,
      projectId: project.id,
      loggedByUserId: req.userId!,
      responsibleUserId,
      name: nameRaw.value,
      category: category.present ? category.value : null,
      ownership: nextOwnership,
      assetTagOrSerial: asset.present ? asset.value : null,
      quantity: quantity.present ? quantity.value : 1,
      supplierName: supplier.present ? supplier.value : null,
      hireReference: hireRef.present ? hireRef.value : null,
      dailyRate: dailyRate.present ? dailyRate.value : null,
      onSiteAt: onSiteAt.present && onSiteAt.value ? onSiteAt.value : undefined,
      expectedOffHireAt: expectedOffHireAt.present ? expectedOffHireAt.value : null,
      notes: notes.present ? notes.value : null,
    },
    include: PLANT_INCLUDE,
  });
  const data = S.plantLog(created);
  publish(req, project.companyId, data);
  res.status(201).json(data);
});

router.put('/:id', async (req: AuthedRequest, res) => {
  const existing = await loadLog(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!canManagePlant(req, existing.project)) return res.status(403).json({ error: 'Forbidden' });

  const body = bodyOf(req);
  const role = effectiveRole(req);
  const data: Prisma.PlantLogUpdateInput = {};

  if (hasKey(body, 'name')) {
    const name = parseOptionalString(body, ['name'], 200);
    if (!name.present || name.invalid || !name.value) return res.status(400).json({ error: 'name is required' });
    data.name = name.value;
  }
  const category = parseOptionalString(body, ['category'], 120);
  const asset = parseOptionalString(body, ['asset_tag_or_serial', 'assetTagOrSerial'], 200);
  const supplier = parseOptionalString(body, ['supplier_name', 'supplierName'], 200);
  const hireRef = parseOptionalString(body, ['hire_reference', 'hireReference'], 200);
  const offHireRef = parseOptionalString(body, ['off_hire_reference', 'offHireReference'], 200);
  const notes = parseOptionalString(body, ['notes'], 4000);
  const ownership = parseEnum(body, ['ownership'], OWNERSHIPS);
  const status = parseEnum(body, ['status'], STATUSES);
  const quantity = parseQuantity(body);
  const dailyRate = parseRate(body);
  const onSiteAt = parseOptionalDate(body, ['on_site_at', 'onSiteAt']);
  const expectedOffHireAt = parseOptionalDate(body, ['expected_off_hire_at', 'expectedOffHireAt']);
  if (
    isInvalid(category) ||
    isInvalid(asset) ||
    isInvalid(supplier) ||
    isInvalid(hireRef) ||
    isInvalid(offHireRef) ||
    isInvalid(notes) ||
    isInvalid(ownership) ||
    isInvalid(status) ||
    isInvalid(quantity) ||
    isInvalid(dailyRate) ||
    isInvalid(onSiteAt) ||
    isInvalid(expectedOffHireAt)
  ) {
    return res.status(400).json({ error: 'Invalid plant details' });
  }

  if (category.present) data.category = category.value;
  if (asset.present) data.assetTagOrSerial = asset.value;
  if (supplier.present) data.supplierName = supplier.value;
  if (hireRef.present) data.hireReference = hireRef.value;
  if (offHireRef.present) data.offHireReference = offHireRef.value;
  if (notes.present) data.notes = notes.value;
  if (ownership.present) data.ownership = ownership.value;
  if (quantity.present) data.quantity = quantity.value;
  if (dailyRate.present) data.dailyRate = dailyRate.value;
  if (onSiteAt.present && onSiteAt.value) data.onSiteAt = onSiteAt.value;
  if (expectedOffHireAt.present) data.expectedOffHireAt = expectedOffHireAt.value;

  const nextOwnership = ownership.present ? ownership.value : existing.ownership;
  let nextResponsibleId = existing.responsibleUserId;
  if (hasKey(body, ...RESPONSIBLE_KEYS)) {
    const raw = rawValue(body, ...RESPONSIBLE_KEYS);
    if (raw === null || raw === '') {
      nextResponsibleId = null;
      if (existing.responsibleUserId) data.responsibleUser = { disconnect: true };
    } else {
      const id = String(raw).trim();
      if (!id || !(await userInCompany(existing.companyId, id))) {
        return res.status(400).json({ error: 'Invalid responsible user' });
      }
      nextResponsibleId = id;
      data.responsibleUser = { connect: { id } };
    }
  }
  if (nextOwnership === 'hired' && !nextResponsibleId) {
    return res.status(400).json({ error: 'Choose who is responsible for the hire' });
  }

  if (hasKey(body, 'project_id', 'projectId')) {
    const projectId = String(rawValue(body, 'project_id', 'projectId') ?? '').trim();
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt || project.companyId !== existing.companyId) {
      return res.status(400).json({ error: 'Invalid project' });
    }
    if (!canManagePlant(req, project)) return res.status(403).json({ error: 'Forbidden' });
    data.project = { connect: { id: project.id } };
  }

  if (status.present && status.value !== existing.status) {
    const terminal = status.value === 'off_hired' || status.value === 'returned';
    if (role === 'staff' && (terminal || status.value === 'off_hire_requested')) {
      return res.status(403).json({
        error: terminal
          ? 'Only an admin or supervisor can confirm off-hire'
          : 'Use request off-hire so the office is notified',
      });
    }
    data.status = status.value;
    if (status.value === 'off_hire_requested' && !existing.offHireRequestedAt) {
      data.offHireRequestedAt = new Date();
    }
    if (terminal && !existing.offHiredAt) data.offHiredAt = new Date();
    if (status.value === 'on_site') {
      data.offHiredAt = null;
      data.offHireRequestedAt = null;
    }
  }

  const updated = await prisma.plantLog.update({
    where: { id: existing.id },
    data,
    include: PLANT_INCLUDE,
  });
  const payload = S.plantLog(updated);
  publish(req, existing.companyId, payload);
  res.json(payload);
});

router.post('/:id/request-off-hire', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const existing = await loadLog(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!canManagePlant(req, existing.project)) return res.status(403).json({ error: 'Forbidden' });
  if (role === 'staff' && !canUserWorkOnProject(req.userId!, existing.project)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (existing.ownership !== 'hired') {
    return res.status(400).json({ error: 'Off-hire requests are for hired plant. Ask a supervisor to mark owned plant as returned.' });
  }
  if (existing.status === 'off_hired' || existing.status === 'returned') {
    return res.status(400).json({ error: 'This plant is already off hire' });
  }

  const body = bodyOf(req);
  const noteRaw = parseOptionalString(body, ['note', 'notes'], 1000);
  if (isInvalid(noteRaw)) return res.status(400).json({ error: 'Invalid note' });
  const note = noteRaw.present ? noteRaw.value : null;
  const notes = note ? [existing.notes, `Off-hire request: ${note}`].filter(Boolean).join('\n') : existing.notes;

  const updated = await prisma.plantLog.update({
    where: { id: existing.id },
    data: {
      status: 'off_hire_requested',
      offHireRequestedAt: new Date(),
      notes,
    },
    include: PLANT_INCLUDE,
  });

  const requester = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { firstName: true, lastName: true },
  });
  const requesterName = requester ? `${requester.firstName} ${requester.lastName}`.trim() : 'A site user';
  const projectLabel = existing.project.jobNumber
    ? `${existing.project.name} (${existing.project.jobNumber})`
    : existing.project.name;
  const when = updated.expectedOffHireAt
    ? updated.expectedOffHireAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'not set';
  const title = 'Off-hire requested';
  const summary = `${requesterName} needs ${updated.name} called off hire on ${projectLabel}. Expected off-hire: ${when}.`;
  const text = [
    summary,
    updated.supplierName ? `Supplier: ${updated.supplierName}` : null,
    updated.hireReference ? `Hire reference: ${updated.hireReference}` : null,
    note ? `Note: ${note}` : null,
    'Call the supplier now so the job is not charged extra hire days, then confirm the off-hire in SiteSync.',
  ]
    .filter(Boolean)
    .join('\n');
  const html = [
    `<p>${escapeHtml(summary)}</p>`,
    updated.supplierName ? `<p>Supplier: ${escapeHtml(updated.supplierName)}</p>` : '',
    updated.hireReference ? `<p>Hire reference: ${escapeHtml(updated.hireReference)}</p>` : '',
    note ? `<p>Note: ${escapeHtml(note)}</p>` : '',
    '<p>Call the supplier now so the job is not charged extra hire days, then confirm the off-hire in SiteSync.</p>',
  ].join('');

  const managers = (await companyManagers(existing.companyId)).filter((u) => u.id !== req.userId);
  const io = req.app.get('io') as IoServer | undefined;
  await Promise.all(
    managers.map(async (manager) => {
      try {
        await createNotification(prisma, io, {
          userId: manager.id,
          title,
          body: summary,
          type: 'warning',
          actionRoute: 'PlantLog',
          actionParams: { projectId: existing.projectId },
        });
      } catch (err) {
        console.error('[plant-log] notification failed', err);
      }
      if (!manager.email) return;
      try {
        await sendMail({
          to: manager.email,
          subject: `Off-hire requested: ${updated.name} — ${existing.project.name}`,
          text,
          html,
        });
      } catch (err) {
        console.error('[plant-log] email failed', err);
      }
    })
  );

  const payload = S.plantLog(updated);
  publish(req, existing.companyId, payload);
  res.json(payload);
});

router.post('/:id/confirm-off-hire', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Only an admin or supervisor can confirm off-hire' });
  }
  const existing = await loadLog(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId) || existing.project.deletedAt) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (existing.status === 'off_hired' || existing.status === 'returned') {
    return res.status(400).json({ error: 'This plant is already off hire' });
  }

  const body = bodyOf(req);
  const ref = parseOptionalString(body, ['off_hire_reference', 'offHireReference'], 200);
  if (isInvalid(ref)) return res.status(400).json({ error: 'Invalid off-hire reference' });
  const offHireReference = ref.present ? ref.value : null;
  if (existing.ownership === 'hired' && !offHireReference) {
    return res.status(400).json({ error: 'off_hire_reference is required to confirm hired plant off-hire' });
  }
  const nextStatus: PlantLogStatus = existing.ownership === 'owned' ? 'returned' : 'off_hired';
  const offHiredAt = new Date();

  const updated = await prisma.plantLog.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      offHireReference,
      offHiredAt,
    },
    include: PLANT_INCLUDE,
  });

  const projectLabel = existing.project.jobNumber
    ? `${existing.project.name} (${existing.project.jobNumber})`
    : existing.project.name;
  const verb = nextStatus === 'returned' ? 'returned' : 'called off hire';
  const title = nextStatus === 'returned' ? 'Plant returned' : 'Off-hire confirmed';
  const summary = `${updated.name} on ${projectLabel} was ${verb}${
    offHireReference ? ` (ref ${offHireReference})` : ''
  }.`;
  const targets = new Set<string>();
  if (existing.responsibleUserId) targets.add(existing.responsibleUserId);
  targets.add(existing.loggedByUserId);
  if (req.userId) targets.delete(req.userId);

  const people = await prisma.user.findMany({
    where: { id: { in: [...targets] }, isActive: true, deletedAt: null },
    select: { id: true, email: true },
  });
  const io = req.app.get('io') as IoServer | undefined;
  await Promise.all(
    people.map(async (person) => {
      try {
        await createNotification(prisma, io, {
          userId: person.id,
          title,
          body: summary,
          type: 'success',
          actionRoute: 'PlantLog',
          actionParams: { projectId: existing.projectId },
        });
      } catch (err) {
        console.error('[plant-log] notification failed', err);
      }
      if (!person.email) return;
      try {
        await sendMail({
          to: person.email,
          subject: `${title}: ${updated.name}`,
          text: summary,
          html: `<p>${escapeHtml(summary)}</p>`,
        });
      } catch (err) {
        console.error('[plant-log] email failed', err);
      }
    })
  );

  const payload = S.plantLog(updated);
  publish(req, existing.companyId, payload);
  res.json(payload);
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  if (!['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Only an admin can delete a plant log' });
  }
  const existing = await prisma.plantLog.findUnique({
    where: { id: req.params.id },
    include: { project: true },
  });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!sameCompany(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });
  await prisma.plantLog.delete({ where: { id: existing.id } });
  publish(req, existing.companyId, { id: existing.id, deleted: true });
  res.status(204).send();
});

export default router;
