import { Router } from 'express';
import type { Prisma, VariationStatus } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';
import { canUserWorkOnProject } from '../lib/projectAccess';
import { dispatchPortalWebhook } from '../lib/portalWebhook';
import {
  notifyOfficeOfVariation,
  notifySubmitterOfVariationUpdate,
} from '../lib/variationNotify';
import { acceptVariationOntoWorks, projectStaffIds, statusAddsToWorks } from '../lib/acceptVariationOntoWorks';

const router = Router();
router.use(authMiddleware);

const STATUSES: VariationStatus[] = ['submitted', 'approved', 'priced', 'invoiced', 'rejected'];

const variationInclude = {
  project: { select: { name: true, jobNumber: true, companyId: true } },
  submittedBy: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.VariationInclude;

type VariationRecord = Prisma.VariationGetPayload<{ include: typeof variationInclude }>;

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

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

function isStatus(value: string): value is VariationStatus {
  return (STATUSES as string[]).includes(value);
}

function companyScope(req: AuthedRequest): Prisma.VariationWhereInput {
  if (req.userRole === 'superadmin') {
    return req.companyId ? { companyId: req.companyId } : {};
  }
  return { companyId: req.companyId! };
}

function visibilityScope(req: AuthedRequest): Prisma.VariationWhereInput {
  const role = effectiveRole(req);
  if (role === 'admin' || role === 'supervisor' || role === 'superadmin') {
    return companyScope(req);
  }
  const uid = req.userId!;
  return {
    ...companyScope(req),
    OR: [
      { submittedByUserId: uid },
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

function readOptionalNumber(
  value: unknown,
  field: string
): { ok: true; present: boolean; value: number | null } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, present: false, value: null };
  if (value === null || value === '') return { ok: true, present: true, value: null };
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${field} must be a number of zero or more` };
  }
  return { ok: true, present: true, value: n };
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
    urls.push(url);
    if (urls.length > 12) return { ok: false, error: 'Attach at most 12 photos' };
  }
  return { ok: true, urls };
}

function nextVariationNumber(existing: string[]): string {
  let max = 0;
  for (const value of existing) {
    const match = /^VAR-(\d+)$/.exec(value);
    if (!match) continue;
    max = Math.max(max, Number.parseInt(match[1], 10));
  }
  return `VAR-${String(max + 1).padStart(3, '0')}`;
}

function emitVariation(
  req: AuthedRequest,
  event: 'variation:created' | 'variation:updated',
  companyId: string,
  payload: unknown
) {
  const io = req.app.get('io') as IoServer | undefined;
  io?.to(`company:${companyId}`).emit(event, payload);
}

router.get('/', async (req: AuthedRequest, res) => {
  const projectId = queryString(req.query.project_id) ?? queryString(req.query.projectId);
  const statusRaw = queryString(req.query.status);
  if (statusRaw && !isStatus(statusRaw)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const where: Prisma.VariationWhereInput = {
    ...visibilityScope(req),
    ...(projectId ? { projectId } : {}),
    ...(statusRaw && isStatus(statusRaw) ? { status: statusRaw } : {}),
  };

  const list = await prisma.variation.findMany({
    where,
    include: variationInclude,
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  res.json(list.map((row) => S.variation(row)));
});

router.post('/', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['staff', 'supervisor', 'admin', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const projectId = queryString(body.project_id) ?? queryString(body.projectId);
  const title = readLimitedText(body.title, 200, 'title');
  const description = readLimitedText(body.description, 8000, 'description');
  if (!title.ok) return res.status(400).json({ error: title.error });
  if (!description.ok) return res.status(400).json({ error: description.error });
  if (!projectId || !title.value || !description.value) {
    return res.status(400).json({ error: 'project_id, title, and description are required' });
  }

  const instructed = readLimitedText(body.instructed_by ?? body.instructedBy, 200, 'instructed_by');
  const materials = readLimitedText(
    body.materials_summary ?? body.materialsSummary,
    4000,
    'materials_summary'
  );
  const signer = readLimitedText(
    body.client_signer_name ?? body.clientSignerName,
    200,
    'client_signer_name'
  );
  const signature = readLimitedText(
    body.client_signature_data ?? body.clientSignatureData,
    200_000,
    'client_signature_data'
  );
  const hours = readOptionalNumber(body.labour_hours ?? body.labourHours, 'labour_hours');
  const estimate = readOptionalNumber(
    body.estimated_value ?? body.estimatedValue,
    'estimated_value'
  );
  const photos = readPhotoUrls(body.photo_urls ?? body.photoUrls);
  const fields = [instructed, materials, signer, signature, hours, estimate, photos];
  for (const field of fields) {
    if (!field.ok) return res.status(400).json({ error: field.error });
  }
  if (!instructed.ok || !materials.ok || !signer.ok || !signature.ok || !hours.ok || !estimate.ok || !photos.ok) {
    return res.status(400).json({ error: 'Invalid variation' });
  }

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt != null) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if (req.userRole !== 'superadmin' && project.companyId !== req.companyId) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if (req.userRole === 'superadmin' && req.companyId && project.companyId !== req.companyId) {
    return res.status(400).json({ error: 'Invalid project' });
  }
  if ((role === 'staff' || role === 'supervisor') && !canUserWorkOnProject(req.userId!, project)) {
    return res.status(403).json({ error: 'You can only raise a variation on a job assigned to you' });
  }

  const submitter = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { firstName: true, lastName: true },
  });
  const submittedByName = submitter
    ? `${submitter.firstName} ${submitter.lastName}`.trim()
    : 'Site team';

  let created: VariationRecord | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      created = await prisma.$transaction(async (tx) => {
        const existing = await tx.variation.findMany({
          where: { projectId: project.id },
          select: { variationNumber: true },
        });
        return tx.variation.create({
          data: {
            companyId: project.companyId,
            projectId: project.id,
            submittedByUserId: req.userId!,
            variationNumber: nextVariationNumber(existing.map((row) => row.variationNumber)),
            title: title.value!,
            description: description.value!,
            instructedBy: instructed.value,
            labourHours: hours.value,
            materialsSummary: materials.value,
            estimatedValue: estimate.value,
            photoUrls: photos.urls,
            clientSignerName: signer.value,
            clientSignatureData: signature.value,
            clientSignedAt: signature.value ? new Date() : null,
            status: 'submitted',
          },
          include: variationInclude,
        });
      });
      break;
    } catch (err) {
      if (isUniqueViolation(err) && attempt < 4) continue;
      if (isUniqueViolation(err)) {
        return res.status(409).json({ error: 'Could not allocate a variation number. Please try again.' });
      }
      throw err;
    }
  }
  if (!created) {
    return res.status(500).json({ error: 'Could not save variation' });
  }

  const payload = S.variation(created, { includeSignature: true });
  emitVariation(req, 'variation:created', created.companyId, payload);
  dispatchPortalWebhook('variation.created', created.companyId, payload);

  const io = req.app.get('io') as IoServer | undefined;
  void notifyOfficeOfVariation(io, {
    companyId: created.companyId,
    projectId: project.id,
    variationId: created.id,
    submittedByUserId: created.submittedByUserId,
    variationNumber: created.variationNumber,
    title: created.title,
    description: created.description,
    instructedBy: created.instructedBy,
    labourHours: created.labourHours,
    materialsSummary: created.materialsSummary,
    estimatedValue: created.estimatedValue,
    clientSignerName: created.clientSignerName,
    clientSignedAt: created.clientSignedAt,
    hasSignature: Boolean(created.clientSignatureData),
    jobNumber: project.jobNumber,
    jobName: project.name,
    submittedByName,
  }).catch((err: unknown) => {
    console.error('[variations] office notify failed', err);
  });

  res.status(201).json(payload);
});

router.get('/:id', async (req: AuthedRequest, res) => {
  const row = await prisma.variation.findFirst({
    where: { id: req.params.id, ...visibilityScope(req) },
    include: variationInclude,
  });
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json(S.variation(row, { includeSignature: true }));
});

router.put('/:id/status', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (!['admin', 'supervisor', 'superadmin'].includes(role)) {
    return res.status(403).json({ error: 'Only an admin or supervisor can update a variation' });
  }

  const existing = await prisma.variation.findUnique({
    where: { id: req.params.id },
    include: variationInclude,
  });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (req.userRole !== 'superadmin' && existing.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.userRole === 'superadmin' && req.companyId && existing.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const statusRaw = body.status === undefined || body.status === null ? undefined : String(body.status).trim();
  if (statusRaw !== undefined && !isStatus(statusRaw)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const estimate = readOptionalNumber(
    body.estimated_value !== undefined ? body.estimated_value : body.estimatedValue,
    'estimated_value'
  );
  if (!estimate.ok) return res.status(400).json({ error: estimate.error });
  const notesField = body.office_notes !== undefined ? body.office_notes : body.officeNotes;
  const notesPresent = body.office_notes !== undefined || body.officeNotes !== undefined;
  const notes = readLimitedText(notesPresent ? notesField : undefined, 8000, 'office_notes');
  if (!notes.ok) return res.status(400).json({ error: notes.error });
  if (statusRaw === undefined && !estimate.present && !notesPresent) {
    return res.status(400).json({ error: 'status, estimated_value, or office_notes required' });
  }

  const nextStatus = statusRaw && isStatus(statusRaw) ? statusRaw : existing.status;
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.variation.update({
      where: { id: existing.id },
      data: {
        status: statusRaw && isStatus(statusRaw) ? statusRaw : undefined,
        estimatedValue: estimate.present ? estimate.value : undefined,
        officeNotes: notesPresent ? notes.value : undefined,
        reviewedByUserId: req.userId!,
        reviewedAt: new Date(),
      },
      include: variationInclude,
    });
    if (statusAddsToWorks(nextStatus)) {
      await acceptVariationOntoWorks(tx, row, req.userId!);
    }
    return tx.variation.findUniqueOrThrow({
      where: { id: row.id },
      include: variationInclude,
    });
  });
  const addedToWorks = Boolean(updated.addedToWorksAt) && !existing.addedToWorksAt;

  const payload = S.variation(updated, { includeSignature: true });
  emitVariation(req, 'variation:updated', updated.companyId, payload);
  if (addedToWorks) {
    const io = req.app.get('io') as IoServer | undefined;
    io?.to(`company:${updated.companyId}`).emit('project_works:updated', {
      companyId: updated.companyId,
      projectId: updated.projectId,
    });
  }
  dispatchPortalWebhook('variation.updated', updated.companyId, {
    ...payload,
    addedToWorks: Boolean(updated.addedToWorksAt),
  });

  const io = req.app.get('io') as IoServer | undefined;
  const jobName = updated.project?.name ?? 'Job';
  const notifyIds = new Set<string>();
  if (addedToWorks) {
    notifyIds.add(updated.submittedByUserId);
    for (const id of await projectStaffIds(prisma, updated.projectId)) notifyIds.add(id);
  } else if (updated.submittedByUserId !== req.userId) {
    notifyIds.add(updated.submittedByUserId);
  }
  notifyIds.delete(req.userId!);
  void Promise.all(
    Array.from(notifyIds).map((userId) =>
      notifySubmitterOfVariationUpdate(io, {
        userId,
        variationId: updated.id,
        variationNumber: updated.variationNumber,
        projectId: updated.projectId,
        jobName,
        status: updated.status,
        officeNotes: updated.officeNotes,
        addedToWorks,
      })
    )
  ).catch((err: unknown) => {
    console.error('[variations] submitter notify failed', err);
  });

  res.json(payload);
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  const existing = await prisma.variation.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (req.userRole !== 'superadmin' && existing.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.userRole === 'superadmin' && req.companyId && existing.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const role = effectiveRole(req);
  const isAdmin = role === 'admin' || role === 'superadmin';
  const isSubmitter = existing.submittedByUserId === req.userId && existing.status === 'submitted';
  if (!isAdmin && !isSubmitter) {
    return res.status(403).json({ error: 'You can only delete your own variation while it is still submitted' });
  }

  await prisma.variation.delete({ where: { id: existing.id } });
  emitVariation(req, 'variation:updated', existing.companyId, {
    id: existing.id,
    company_id: existing.companyId,
    deleted: true,
  });
  dispatchPortalWebhook('variation.updated', existing.companyId, {
    id: existing.id,
    companyId: existing.companyId,
    deleted: true,
  });
  res.status(204).end();
});

export default router;
