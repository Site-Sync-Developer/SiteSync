import { Router } from 'express';
import type { Prisma, Project, ProjectRams, RamsSignOff, User } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import { canUserWorkOnProject, canViewProject } from '../lib/projectAccess';
import { emitCompanyEvent } from '../lib/companyRealtime';

const router = Router();
router.use(authMiddleware);

function isManager(req: AuthedRequest) {
  return ['admin', 'supervisor', 'superadmin'].includes(effectiveRole(req));
}

function ioOf(req: AuthedRequest) {
  return req.app.get('io') as IoServer | undefined;
}

type Person = Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>;

function personJson(u: Person) {
  return {
    id: u.id,
    first_name: u.firstName,
    last_name: u.lastName,
    email: u.email,
  };
}

function signOffJson(row: RamsSignOff & { user?: Person }) {
  return {
    id: row.id,
    rams_id: row.ramsId,
    project_id: row.projectId,
    user_id: row.userId,
    version: row.version,
    signed_at: row.signedAt.toISOString(),
    signer_name: row.signerName,
    signature_data: row.signatureData,
    user: row.user ? personJson(row.user) : undefined,
  };
}

function ramsJson(
  rams: ProjectRams,
  extras: {
    signedByMe: boolean;
    mySignOff: (RamsSignOff & { user?: Person }) | null;
    signOffs?: (RamsSignOff & { user?: Person })[];
    unsignedUsers?: Person[];
  }
) {
  return {
    id: rams.id,
    company_id: rams.companyId,
    project_id: rams.projectId,
    title: rams.title,
    document_url: rams.documentUrl,
    summary_text: rams.summaryText,
    version: rams.version,
    require_sign_off_before_clock_in: rams.requireSignOffBeforeClockIn,
    is_active: rams.isActive,
    uploaded_by_user_id: rams.uploadedByUserId,
    created_at: rams.createdAt.toISOString(),
    updated_at: rams.updatedAt.toISOString(),
    signed_by_me: extras.signedByMe,
    my_sign_off: extras.mySignOff ? signOffJson(extras.mySignOff) : null,
    ...(extras.signOffs ? { sign_offs: extras.signOffs.map(signOffJson) } : {}),
    ...(extras.unsignedUsers ? { unsigned_users: extras.unsignedUsers.map(personJson) } : {}),
  };
}

async function loadVisibleProject(req: AuthedRequest, projectId: string): Promise<Project | null | false> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.deletedAt != null) return null;
  if (req.userRole !== 'superadmin' && project.companyId !== req.companyId) return false;
  if (!canViewProject(req, project) && !canUserWorkOnProject(req.userId!, project)) return false;
  return project;
}

function assignedPeopleIds(project: Project): string[] {
  const ids = new Set<string>();
  if (project.supervisorId) ids.add(project.supervisorId);
  if (project.assignedStaffId) ids.add(project.assignedStaffId);
  for (const id of project.assignedStaffIds ?? []) ids.add(id);
  return Array.from(ids);
}

/** GET /api/rams?project_id= — active RAMS plus the caller's sign-off. Managers also get signed vs unsigned. */
router.get('/', async (req: AuthedRequest, res) => {
  const projectId = String(req.query.project_id ?? req.query.projectId ?? '').trim();
  if (!projectId) return res.status(400).json({ error: 'project_id required' });

  const project = await loadVisibleProject(req, projectId);
  if (project === null) return res.status(404).json({ error: 'Project not found' });
  if (project === false) return res.status(403).json({ error: 'Forbidden' });

  const ramsList = await prisma.projectRams.findMany({
    where: { projectId, isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  const manager = isManager(req);
  const people = manager
    ? await prisma.user.findMany({
        where: { id: { in: assignedPeopleIds(project) }, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, email: true },
      })
    : [];

  const signOffs = await prisma.ramsSignOff.findMany({
    where: {
      ramsId: { in: ramsList.map((r) => r.id) },
      ...(manager ? {} : { userId: req.userId! }),
    },
    include: manager ? { user: { select: { id: true, firstName: true, lastName: true, email: true } } } : undefined,
  });

  const payload = ramsList.map((rams) => {
    const rows = signOffs.filter((s) => s.ramsId === rams.id && s.version === rams.version);
    const mine = rows.find((s) => s.userId === req.userId) ?? null;
    const signedIds = new Set(rows.map((s) => s.userId));
    return ramsJson(rams, {
      signedByMe: Boolean(mine),
      mySignOff: mine,
      signOffs: manager ? rows : undefined,
      unsignedUsers: manager ? people.filter((p) => !signedIds.has(p.id)) : undefined,
    });
  });

  res.json({ rams: payload });
});

/** POST /api/rams — create a RAMS, or upload a new version of an existing one (version bump forces re-sign). */
router.post('/', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });

  const body = req.body ?? {};
  const projectId = String(body.project_id ?? body.projectId ?? '').trim();
  const title = String(body.title ?? '').trim();
  if (!projectId || !title) return res.status(400).json({ error: 'project_id and title required' });

  const project = await loadVisibleProject(req, projectId);
  if (project === null) return res.status(404).json({ error: 'Project not found' });
  if (project === false) return res.status(403).json({ error: 'Forbidden' });

  const documentUrlRaw = body.document_url ?? body.documentUrl;
  const summaryRaw = body.summary_text ?? body.summaryText;
  const requireRaw = body.require_sign_off_before_clock_in ?? body.requireSignOffBeforeClockIn;
  const activeRaw = body.is_active ?? body.isActive;
  const bumpRaw = body.bump_version ?? body.bumpVersion;

  const documentUrl =
    documentUrlRaw === undefined ? undefined : documentUrlRaw == null || documentUrlRaw === '' ? null : String(documentUrlRaw);
  const summaryText =
    summaryRaw === undefined ? undefined : summaryRaw == null || String(summaryRaw).trim() === '' ? null : String(summaryRaw);
  const requireSignOff = requireRaw === undefined ? undefined : Boolean(requireRaw);
  const isActive = activeRaw === undefined ? undefined : Boolean(activeRaw);
  const bumpVersion = bumpRaw === undefined ? true : Boolean(bumpRaw);

  const existingId = String(body.id ?? body.rams_id ?? body.ramsId ?? '').trim();
  let existing: ProjectRams | null = null;
  if (existingId) {
    existing = await prisma.projectRams.findUnique({ where: { id: existingId } });
    if (!existing || existing.projectId !== project.id) return res.status(404).json({ error: 'RAMS not found' });
  } else {
    existing = await prisma.projectRams.findFirst({
      where: { projectId: project.id, isActive: true, title: { equals: title, mode: 'insensitive' } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  const data: Prisma.ProjectRamsUpdateInput = {
    title,
    uploadedBy: { connect: { id: req.userId! } },
    ...(documentUrl !== undefined ? { documentUrl } : {}),
    ...(summaryText !== undefined ? { summaryText } : {}),
    ...(requireSignOff !== undefined ? { requireSignOffBeforeClockIn: requireSignOff } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
  };

  let saved: ProjectRams;
  let action: 'created' | 'updated';
  if (!existing) {
    saved = await prisma.projectRams.create({
      data: {
        companyId: project.companyId,
        projectId: project.id,
        title,
        documentUrl: documentUrl ?? null,
        summaryText: summaryText ?? null,
        requireSignOffBeforeClockIn: requireSignOff ?? true,
        isActive: isActive ?? true,
        uploadedByUserId: req.userId!,
        version: 1,
      },
    });
    action = 'created';
  } else {
    const shouldBump = bumpVersion;
    saved = await prisma.projectRams.update({
      where: { id: existing.id },
      data: {
        ...data,
        ...(shouldBump ? { version: { increment: 1 } } : {}),
      },
    });
    action = 'updated';
  }

  emitCompanyEvent(ioOf(req), project.companyId, 'rams:updated', {
    action,
    project_id: project.id,
    rams_id: saved.id,
    version: saved.version,
  });

  res.status(action === 'created' ? 201 : 200).json(
    ramsJson(saved, { signedByMe: false, mySignOff: null, signOffs: [], unsignedUsers: [] })
  );
});

/** POST /api/rams/:id/sign — assigned worker records a sign-off for the current version. */
router.post('/:id/sign', async (req: AuthedRequest, res) => {
  const rams = await prisma.projectRams.findUnique({
    where: { id: req.params.id },
    include: { project: true },
  });
  if (!rams || !rams.isActive || rams.project.deletedAt != null) {
    return res.status(404).json({ error: 'RAMS not found' });
  }
  if (req.userRole !== 'superadmin' && rams.companyId !== req.companyId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (!canUserWorkOnProject(req.userId!, rams.project)) {
    return res.status(403).json({ error: 'Only staff assigned to this job can sign the RAMS' });
  }

  const signer = await prisma.user.findUnique({ where: { id: req.userId! } });
  if (!signer) return res.status(401).json({ error: 'Invalid user' });

  const body = req.body ?? {};
  const provided = String(body.signer_name ?? body.signerName ?? '').trim();
  const signerName = provided || `${signer.firstName} ${signer.lastName}`.trim();
  if (!signerName) return res.status(400).json({ error: 'signer_name required' });

  const signatureRaw = body.signature_data ?? body.signatureData;
  const signatureData =
    signatureRaw == null || signatureRaw === '' ? null : String(signatureRaw).slice(0, 500_000);

  try {
    const created = await prisma.ramsSignOff.create({
      data: {
        companyId: rams.companyId,
        ramsId: rams.id,
        projectId: rams.projectId,
        userId: signer.id,
        version: rams.version,
        signerName,
        signatureData,
      },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });
    emitCompanyEvent(ioOf(req), rams.companyId, 'rams:updated', {
      action: 'signed',
      project_id: rams.projectId,
      rams_id: rams.id,
      user_id: signer.id,
      version: rams.version,
    });
    return res.status(201).json(signOffJson(created));
  } catch (err) {
    const code = typeof err === 'object' && err && 'code' in err ? (err as { code?: string }).code : undefined;
    if (code !== 'P2002') throw err;
    const existing = await prisma.ramsSignOff.findUnique({
      where: { ramsId_userId_version: { ramsId: rams.id, userId: signer.id, version: rams.version } },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });
    if (!existing) throw err;
    return res.json(signOffJson(existing));
  }
});

export default router;
