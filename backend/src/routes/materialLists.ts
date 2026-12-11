import { Router } from 'express';
import type { Server as IoServer } from 'socket.io';
import type { MaterialListPriority, MaterialListStatus, Prisma } from '@prisma/client';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';
import { canUserWorkOnProject } from '../lib/projectAccess';
import { createNotification } from '../lib/createNotification';
import { sendMaterialListEmail } from '../lib/materialListMail';
import { publishPortalWebhook } from '../lib/portalWebhook';

const router = Router();
router.use(authMiddleware);

const STATUSES: MaterialListStatus[] = ['submitted', 'ordered', 'delivered', 'cancelled'];
const PRIORITIES: MaterialListPriority[] = ['normal', 'urgent'];

const listInclude = {
  items: { orderBy: { sortOrder: 'asc' as const } },
  project: { select: { id: true, name: true, jobNumber: true, address: true, companyId: true } },
  submittedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.MaterialListInclude;

type MaterialListRow = Prisma.MaterialListGetPayload<{ include: typeof listInclude }>;

function ioOf(req: AuthedRequest): IoServer | undefined {
  return req.app.get('io') as IoServer | undefined;
}

function emitMaterialList(
  io: IoServer | undefined,
  event: 'material_list:created' | 'material_list:updated',
  companyId: string,
  data: unknown
) {
  io?.to(`company:${companyId}`).emit(event, data);
  const webhookEvent = event === 'material_list:created' ? 'material_list.created' : 'material_list.updated';
  publishPortalWebhook(webhookEvent, companyId, data);
}

function jobLabel(project: { jobNumber?: string | null; name: string }): string {
  const number = project.jobNumber?.trim();
  return number ? `${number} — ${project.name}` : project.name;
}

function parseQuantity(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return Math.round(n * 1000) / 1000;
}

function cleanText(value: unknown, max: number): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, max);
}

async function loadList(id: string): Promise<MaterialListRow | null> {
  return prisma.materialList.findUnique({ where: { id }, include: listInclude });
}

function companyScoped(req: AuthedRequest, companyId: string): boolean {
  if (req.userRole === 'superadmin') return !req.companyId || req.companyId === companyId;
  return req.companyId === companyId;
}

router.get('/', async (req: AuthedRequest, res) => {
  const projectId = typeof req.query.project_id === 'string' ? req.query.project_id.trim() : '';
  const statusRaw = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  if (statusRaw && !STATUSES.includes(statusRaw as MaterialListStatus)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const and: Prisma.MaterialListWhereInput[] = [];
  const role = effectiveRole(req);
  if (req.userRole !== 'superadmin') {
    and.push({ companyId: req.companyId! });
  } else if (req.companyId) {
    and.push({ companyId: req.companyId });
  }
  if (role === 'staff') {
    and.push({
      OR: [
        { submittedByUserId: req.userId! },
        {
          project: {
            deletedAt: null,
            OR: [
              { assignedStaffId: req.userId! },
              { assignedStaffIds: { has: req.userId! } },
              { supervisorId: req.userId! },
            ],
          },
        },
      ],
    });
  }
  if (projectId) and.push({ projectId });
  if (statusRaw) and.push({ status: statusRaw as MaterialListStatus });

  const lists = await prisma.materialList.findMany({
    where: and.length ? { AND: and } : {},
    include: listInclude,
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  res.json(lists.map(S.materialList));
});

router.post('/', async (req: AuthedRequest, res) => {
  const body = req.body ?? {};
  const projectId = String(body.project_id ?? body.projectId ?? '').trim();
  if (!projectId) return res.status(400).json({ error: 'project_id required' });

  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return res.status(400).json({ error: 'At least one material item is required' });
  }
  if (rawItems.length > 100) {
    return res.status(400).json({ error: 'A material list can include at most 100 items' });
  }

  const items: { name: string; quantity: number; unit: string; notes: string | null; sortOrder: number }[] = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const row = rawItems[index] ?? {};
    const name = cleanText(row.name, 200);
    const unit = cleanText(row.unit, 32);
    const quantity = parseQuantity(row.quantity);
    if (!name || !unit || quantity == null) {
      return res.status(400).json({
        error: `Item ${index + 1} needs a name, a unit, and a quantity greater than zero`,
      });
    }
    items.push({
      name,
      quantity,
      unit: unit.toLowerCase(),
      notes: cleanText(row.notes, 500),
      sortOrder: index,
    });
  }

  const priorityRaw = String(body.priority ?? 'normal').trim();
  if (!PRIORITIES.includes(priorityRaw as MaterialListPriority)) {
    return res.status(400).json({ error: 'priority must be normal or urgent' });
  }
  const priority = priorityRaw as MaterialListPriority;

  let neededBy: Date | null = null;
  const neededRaw = body.deliver_by ?? body.deliverBy ?? body.needed_by ?? body.neededBy;
  if (neededRaw != null && String(neededRaw).trim() !== '') {
    const parsed = new Date(String(neededRaw));
    if (Number.isNaN(parsed.getTime())) {
      return res.status(400).json({ error: 'deliver_by must be a valid date' });
    }
    neededBy = parsed;
  }
  const deliverByNote = cleanText(body.deliver_by_note ?? body.deliverByNote, 32);
  if (deliverByNote && !neededBy) {
    return res.status(400).json({ error: 'Choose a deliver-by date to go with the time' });
  }

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if (req.userRole !== 'superadmin' && project.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.userRole === 'superadmin' && req.companyId && project.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const role = effectiveRole(req);
  if (role === 'staff' && !canUserWorkOnProject(req.userId!, project)) {
    return res.status(403).json({ error: 'You can only send a material list for a job you are assigned to' });
  }
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const created = await prisma.materialList.create({
    data: {
      companyId: project.companyId,
      projectId: project.id,
      submittedByUserId: req.userId!,
      status: 'submitted',
      priority,
      neededBy,
      deliverByNote,
      notes: cleanText(body.notes, 4000),
      items: { create: items },
    },
    include: listInclude,
  });

  const payload = S.materialListEventPayload(created);
  const io = ioOf(req);
  emitMaterialList(io, 'material_list:created', created.companyId, payload);

  res.status(201).json(payload);

  void deliverMaterialList(created, io).catch((err) => {
    console.error('[material-lists] delivery failed', err);
  });
});

router.put('/:id/status', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Only supervisors and admins can update material list status' });
  }
  const existing = await loadList(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!companyScoped(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const body = req.body ?? {};
  const statusRaw = String(body.status ?? '').trim();
  if (!STATUSES.includes(statusRaw as MaterialListStatus)) {
    return res.status(400).json({ error: 'status must be submitted, ordered, delivered, or cancelled' });
  }
  const status = statusRaw as MaterialListStatus;
  const managerNotes =
    body.manager_notes !== undefined || body.managerNotes !== undefined
      ? cleanText(body.manager_notes ?? body.managerNotes, 4000)
      : undefined;

  const updated = await prisma.materialList.update({
    where: { id: existing.id },
    data: {
      status,
      ...(managerNotes !== undefined ? { managerNotes } : {}),
    },
    include: listInclude,
  });
  const payload = S.materialListEventPayload(updated);
  const io = ioOf(req);
  emitMaterialList(io, 'material_list:updated', updated.companyId, payload);

  const becameReady = status !== existing.status && (status === 'ordered' || status === 'delivered');
  if (becameReady && updated.submittedByUserId !== req.userId) {
    const label = jobLabel(updated.project);
    const title = status === 'ordered' ? 'Materials ordered' : 'Materials delivered';
    const note = updated.managerNotes?.trim();
    void createNotification(prisma, io, {
      userId: updated.submittedByUserId,
      title,
      body: note
        ? `${label} is now ${status}. ${note}`
        : `${label} is now ${status}.`,
      type: 'success',
      actionRoute: 'MaterialLists',
      actionParams: { materialListId: updated.id, projectId: updated.projectId },
    }).catch((err) => console.error('[material-lists] status notification failed', err));
  }

  res.json(payload);
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  const existing = await loadList(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!companyScoped(req, existing.companyId)) return res.status(403).json({ error: 'Forbidden' });

  const role = effectiveRole(req);
  const isAdmin = role === 'admin' || role === 'superadmin';
  const isSubmitter = existing.submittedByUserId === req.userId && existing.status === 'submitted';
  if (!isAdmin && !isSubmitter) {
    return res.status(403).json({ error: 'You can only delete your own list while it is still submitted' });
  }

  await prisma.materialList.delete({ where: { id: existing.id } });
  const payload = {
    id: existing.id,
    company_id: existing.companyId,
    deleted: true,
    deliverBy: existing.neededBy?.toISOString() ?? null,
    deliverByNote: existing.deliverByNote ?? null,
    deliverByLabel: S.deliverByLabel(existing.neededBy, existing.deliverByNote),
  };
  emitMaterialList(ioOf(req), 'material_list:updated', existing.companyId, payload);
  res.status(204).send();
});

async function deliverMaterialList(list: MaterialListRow, io: IoServer | undefined) {
  const company = await prisma.company.findUnique({
    where: { id: list.companyId },
    select: { id: true, contractsManagerEmail: true, contractsManagerName: true },
  });
  if (!company) return;

  const admins = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [
        { companyId: company.id, role: 'admin' },
        { memberships: { some: { companyId: company.id, role: 'admin' } } },
      ],
    },
    select: { id: true, email: true },
  });

  const configured = company.contractsManagerEmail?.trim().toLowerCase() || '';
  const recipients = configured
    ? [configured]
    : [...new Set(admins.map((admin) => admin.email.trim().toLowerCase()).filter(Boolean))];

  const submitterName = `${list.submittedBy.firstName} ${list.submittedBy.lastName}`.trim();
  let emailedTo: string[] = [];
  if (recipients.length > 0) {
    try {
      emailedTo = await sendMaterialListEmail({
        to: recipients,
        jobNumber: list.project.jobNumber,
        jobName: list.project.name,
        siteAddress: list.project.address,
        submittedByName: submitterName || 'A site user',
        priority: list.priority,
        deliverByLabel: S.deliverByLabel(list.neededBy, list.deliverByNote),
        notes: list.notes,
        items: list.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          notes: item.notes,
        })),
      });
    } catch (err) {
      console.error('[material-lists] email delivery failed', err);
    }
  } else {
    console.warn('[material-lists] no Contracts Manager email and no active admin recipients');
  }

  if (emailedTo.length > 0) {
    const updated = await prisma.materialList.update({
      where: { id: list.id },
      data: { emailedTo: emailedTo.join(', '), emailedAt: new Date() },
      include: listInclude,
    });
    emitMaterialList(io, 'material_list:updated', updated.companyId, S.materialListEventPayload(updated));
  }

  const notifyIds = new Set(admins.map((admin) => admin.id));
  if (configured) {
    const contractsManager = await prisma.user.findFirst({
      where: {
        email: { equals: configured, mode: 'insensitive' },
        isActive: true,
        deletedAt: null,
        OR: [{ companyId: company.id }, { memberships: { some: { companyId: company.id } } }],
      },
      select: { id: true },
    });
    if (contractsManager) notifyIds.add(contractsManager.id);
  }
  notifyIds.delete(list.submittedByUserId);

  const label = jobLabel(list.project);
  const priorityLabel = list.priority === 'urgent' ? 'urgent ' : '';
  await Promise.all(
    [...notifyIds].map((userId) =>
      createNotification(prisma, io, {
        userId,
        title: list.priority === 'urgent' ? 'Urgent material list' : 'Material list submitted',
        body: `${submitterName || 'Someone'} sent a ${priorityLabel}material list for ${label} (${list.items.length} item${list.items.length === 1 ? '' : 's'}).`,
        type: list.priority === 'urgent' ? 'warning' : 'info',
        actionRoute: 'MaterialLists',
        actionParams: { materialListId: list.id, projectId: list.projectId },
      })
    )
  );
}

export default router;
