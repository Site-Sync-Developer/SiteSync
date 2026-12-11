import { Router } from 'express';
import type { Prisma, Project, ProjectWorkItemStatus } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import { canUserWorkOnProject, canViewProject } from '../lib/projectAccess';
import * as S from '../lib/serialize';

const router = Router();
router.use(authMiddleware);

const STATUSES: ProjectWorkItemStatus[] = ['pending', 'in_progress', 'completed'];

function isStatus(value: string): value is ProjectWorkItemStatus {
  return (STATUSES as string[]).includes(value);
}

function readText(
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

async function loadProject(
  req: AuthedRequest,
  projectId: string
): Promise<{ ok: true; project: Project } | { ok: false; status: 400 | 403; error: string }> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt != null) return { ok: false, error: 'Invalid project', status: 400 };
  if (req.userRole !== 'superadmin' && project.companyId !== req.companyId) {
    return { ok: false, error: 'Forbidden', status: 403 };
  }
  if (req.userRole === 'superadmin' && req.companyId && project.companyId !== req.companyId) {
    return { ok: false, error: 'Forbidden', status: 403 };
  }
  return { ok: true, project };
}

function canReadWorks(req: AuthedRequest, project: Project) {
  const role = effectiveRole(req);
  if (role === 'admin' || role === 'supervisor' || role === 'superadmin') return true;
  return canViewProject(req, project) || canUserWorkOnProject(req.userId!, project);
}

function canManageWorks(req: AuthedRequest) {
  return ['admin', 'supervisor', 'superadmin'].includes(effectiveRole(req));
}

function emitWorks(req: AuthedRequest, companyId: string, projectId: string) {
  const io = req.app.get('io') as IoServer | undefined;
  io?.to(`company:${companyId}`).emit('project_works:updated', {
    companyId,
    projectId,
  });
}

router.get('/:projectId/works', async (req: AuthedRequest, res) => {
  const loaded = await loadProject(req, req.params.projectId);
  if (!loaded.ok) return res.status(loaded.status).json({ error: loaded.error });
  if (!canReadWorks(req, loaded.project)) return res.status(403).json({ error: 'Forbidden' });

  const items = await prisma.projectWorkItem.findMany({
    where: { projectId: loaded.project.id, companyId: loaded.project.companyId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  res.json(items.map((item) => S.projectWorkItem(item)));
});

router.post('/:projectId/works', async (req: AuthedRequest, res) => {
  if (!canManageWorks(req)) {
    return res.status(403).json({ error: 'Only an admin or supervisor can add works' });
  }
  const loaded = await loadProject(req, req.params.projectId);
  if (!loaded.ok) return res.status(loaded.status).json({ error: loaded.error });

  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = readText(body.title, 200, 'title');
  if (!title.ok) return res.status(400).json({ error: title.error });
  if (!title.value) return res.status(400).json({ error: 'title is required' });
  const description = readText(body.description, 8000, 'description');
  if (!description.ok) return res.status(400).json({ error: description.error });

  const max = await prisma.projectWorkItem.aggregate({
    where: { projectId: loaded.project.id },
    _max: { sortOrder: true },
  });
  const requestedOrder = body.sort_order ?? body.sortOrder;
  const sortOrder =
    typeof requestedOrder === 'number' && Number.isInteger(requestedOrder)
      ? requestedOrder
      : (max._max.sortOrder ?? -1) + 1;

  const item = await prisma.projectWorkItem.create({
    data: {
      companyId: loaded.project.companyId,
      projectId: loaded.project.id,
      title: title.value,
      description: description.value,
      sortOrder,
      addedByUserId: req.userId,
    },
  });
  emitWorks(req, loaded.project.companyId, loaded.project.id);
  res.status(201).json(S.projectWorkItem(item));
});

router.put('/:projectId/works/:itemId', async (req: AuthedRequest, res) => {
  const loaded = await loadProject(req, req.params.projectId);
  if (!loaded.ok) return res.status(loaded.status).json({ error: loaded.error });

  const existing = await prisma.projectWorkItem.findFirst({
    where: { id: req.params.itemId, projectId: loaded.project.id, companyId: loaded.project.companyId },
  });
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const role = effectiveRole(req);
  const manager = canManageWorks(req);
  const staffOnJob = role === 'staff' && canUserWorkOnProject(req.userId!, loaded.project);
  if (!manager && !staffOnJob) return res.status(403).json({ error: 'Forbidden' });

  const body = (req.body ?? {}) as Record<string, unknown>;
  const touchesCopy =
    body.title !== undefined ||
    body.description !== undefined ||
    body.sort_order !== undefined ||
    body.sortOrder !== undefined;
  if (!manager && touchesCopy) {
    return res.status(403).json({ error: 'Staff can update the status of a work item only' });
  }

  const title = body.title !== undefined ? readText(body.title, 200, 'title') : undefined;
  if (title && !title.ok) return res.status(400).json({ error: title.error });
  if (title?.ok && !title.value) return res.status(400).json({ error: 'title is required' });
  const description = body.description !== undefined ? readText(body.description, 8000, 'description') : undefined;
  if (description && !description.ok) return res.status(400).json({ error: description.error });

  const statusRaw = body.status === undefined || body.status === null ? undefined : String(body.status).trim();
  if (statusRaw !== undefined && !isStatus(statusRaw)) return res.status(400).json({ error: 'Invalid status' });
  if (!manager && statusRaw === undefined && !touchesCopy) {
    return res.status(400).json({ error: 'status is required' });
  }

  const orderRaw = body.sort_order !== undefined ? body.sort_order : body.sortOrder;
  let sortOrder: number | undefined;
  if (orderRaw !== undefined) {
    const order = typeof orderRaw === 'number' ? orderRaw : Number(String(orderRaw));
    if (!Number.isInteger(order)) return res.status(400).json({ error: 'sort_order must be a whole number' });
    sortOrder = order;
  }

  const nextStatus = statusRaw && isStatus(statusRaw) ? statusRaw : undefined;
  const markingComplete = nextStatus === 'completed' && existing.status !== 'completed';
  const clearingComplete = Boolean(nextStatus && nextStatus !== 'completed' && existing.status === 'completed');
  const data: Prisma.ProjectWorkItemUncheckedUpdateInput = {
    title: title?.ok ? title.value! : undefined,
    description: description?.ok ? description.value : undefined,
    sortOrder,
    status: nextStatus,
    completedByUserId: markingComplete ? req.userId : clearingComplete ? null : undefined,
    completedAt: markingComplete ? new Date() : clearingComplete ? null : undefined,
  };

  const item = await prisma.projectWorkItem.update({
    where: { id: existing.id },
    data,
  });
  emitWorks(req, loaded.project.companyId, loaded.project.id);
  res.json(S.projectWorkItem(item));
});

router.delete('/:projectId/works/:itemId', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (role !== 'admin' && role !== 'superadmin') {
    return res.status(403).json({ error: 'Only an admin can delete a work item' });
  }
  const loaded = await loadProject(req, req.params.projectId);
  if (!loaded.ok) return res.status(loaded.status).json({ error: loaded.error });
  const existing = await prisma.projectWorkItem.findFirst({
    where: { id: req.params.itemId, projectId: loaded.project.id, companyId: loaded.project.companyId },
  });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  await prisma.projectWorkItem.delete({ where: { id: existing.id } });
  emitWorks(req, loaded.project.companyId, loaded.project.id);
  res.status(204).end();
});

export default router;
