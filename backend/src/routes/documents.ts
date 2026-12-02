import { Router } from 'express';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import * as S from '../lib/serialize';

const router = Router();
router.use(authMiddleware);

const DOC_TYPES = ['cscs', 'health_safety', 'insurance', 'cpp', 'rams'] as const;
type DocType = (typeof DOC_TYPES)[number];

function isManager(req: AuthedRequest) {
  return ['admin', 'superadmin', 'supervisor'].includes(effectiveRole(req));
}

/** GET /api/documents — managers see company documents (with owner); staff see their own. */
router.get('/', async (req: AuthedRequest, res) => {
  const where = isManager(req)
    ? req.userRole === 'superadmin'
      ? {}
      : { user: { companyId: req.companyId! } }
    : { userId: req.userId! };
  const list = await prisma.document.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 500,
    include: { user: { select: { firstName: true, lastName: true, email: true } } },
  });
  res.json(
    list.map((d) => ({
      ...S.document(d),
      user_name: `${d.user.firstName} ${d.user.lastName}`.trim(),
      user_email: d.user.email,
    }))
  );
});

/** POST /api/documents — register an uploaded file (url from /api/uploads) as a document. */
router.post('/', async (req: AuthedRequest, res) => {
  const body = req.body ?? {};
  const userId = String(body.user_id ?? body.userId ?? req.userId);
  if (userId !== req.userId && !isManager(req)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || (req.userRole !== 'superadmin' && target.companyId !== req.companyId)) {
    return res.status(400).json({ error: 'Invalid user' });
  }
  if (!DOC_TYPES.includes(body.type) || !body.name || !body.url) {
    return res.status(400).json({ error: 'type, name and url are required' });
  }
  const d = await prisma.document.create({
    data: {
      userId,
      type: body.type as DocType,
      name: String(body.name),
      url: String(body.url),
      expiryDate: body.expiry_date ? new Date(body.expiry_date) : null,
    },
  });
  res.status(201).json(S.document(d));
});

async function loadScoped(req: AuthedRequest, id: string) {
  const d = await prisma.document.findUnique({ where: { id }, include: { user: true } });
  if (!d) return null;
  if (req.userRole !== 'superadmin' && d.user.companyId !== req.companyId) return false;
  return d;
}

/** PUT /api/documents/:id — managers verify / set expiry. */
router.put('/:id', async (req: AuthedRequest, res) => {
  if (!['admin', 'superadmin', 'supervisor'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const d = await loadScoped(req, req.params.id);
  if (d === null) return res.status(404).json({ error: 'Not found' });
  if (d === false) return res.status(403).json({ error: 'Forbidden' });
  const body = req.body ?? {};
  const updated = await prisma.document.update({
    where: { id: d.id },
    data: {
      verified: body.verified !== undefined ? Boolean(body.verified) : undefined,
      expiryDate:
        body.expiry_date === null ? null : body.expiry_date ? new Date(body.expiry_date) : undefined,
    },
  });
  res.json(S.document(updated));
});

/** DELETE /api/documents/:id — owner or admin. */
router.delete('/:id', async (req: AuthedRequest, res) => {
  const d = await loadScoped(req, req.params.id);
  if (d === null) return res.status(404).json({ error: 'Not found' });
  if (d === false) return res.status(403).json({ error: 'Forbidden' });
  if (d.userId !== req.userId && !['admin', 'superadmin'].includes(effectiveRole(req))) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.document.delete({ where: { id: d.id } });
  res.json({ ok: true });
});

export default router;
