import { Router } from 'express';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole, invalidateAuthCache } from '../middleware/auth';
import * as S from '../lib/serialize';

const router = Router();
router.use(authMiddleware);

router.get('/', async (req: AuthedRequest, res) => {
  if (req.userRole === 'superadmin') {
    const includeArchived = req.query.include_archived === 'true';
    const list = await prisma.company.findMany({
      where: includeArchived ? {} : { isArchived: false },
      orderBy: { name: 'asc' },
    });
    return res.json(list.map(S.company));
  }
  const memberships = await prisma.companyMembership.findMany({
    where: { userId: req.userId! },
    include: { company: true },
    orderBy: { company: { name: 'asc' } },
  });
  res.json(memberships.map((m) => S.company(m.company)));
});

router.get('/:id', async (req: AuthedRequest, res) => {
  const c = await prisma.company.findUnique({ where: { id: req.params.id } });
  if (!c) return res.status(404).json({ error: 'Not found' });
  if (req.userRole === 'superadmin') {
    return res.json(S.company(c));
  }
  const membership = await prisma.companyMembership.findUnique({
    where: { userId_companyId: { userId: req.userId!, companyId: req.params.id } },
  });
  if (!membership) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  res.json(S.company(c));
});

router.post('/', async (req: AuthedRequest, res) => {
  if (req.userRole !== 'superadmin' && req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.userRole === 'admin') {
    const existing = await prisma.companyMembership.findFirst({
      where: { userId: req.userId! },
    });
    if (existing) {
      return res.status(409).json({ error: 'Admins can only belong to one company' });
    }
  }
  const name = req.body?.name;
  if (!name) return res.status(400).json({ error: 'name required' });
  const c = await prisma.company.create({ data: { name: String(name) } });
  if (req.userRole !== 'superadmin') {
    await prisma.companyMembership.create({
      data: { userId: req.userId!, companyId: c.id, role: 'admin' },
    });
  }
  res.status(201).json(S.company(c));
});

function normalizeOptionalEmail(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const email = String(value).trim().toLowerCase();
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return undefined;
  return email;
}

/** Company admins set the Contracts Manager inbox that receives material lists. */
router.put('/:id/settings', async (req: AuthedRequest, res) => {
  const role = effectiveRole(req);
  if (role !== 'admin' && role !== 'superadmin') {
    return res.status(403).json({ error: 'Only company admins can update these settings' });
  }
  if (req.userRole !== 'superadmin' && req.companyId !== req.params.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const existing = await prisma.company.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const body = req.body ?? {};
  const hasEmail = body.contracts_manager_email !== undefined || body.contractsManagerEmail !== undefined;
  const hasName = body.contracts_manager_name !== undefined || body.contractsManagerName !== undefined;
  if (!hasEmail && !hasName) {
    return res.status(400).json({ error: 'contracts_manager_email or contracts_manager_name required' });
  }

  let email: string | null | undefined;
  if (hasEmail) {
    const raw = body.contracts_manager_email !== undefined ? body.contracts_manager_email : body.contractsManagerEmail;
    if (raw != null && String(raw).trim() !== '' && normalizeOptionalEmail(raw) === undefined) {
      return res.status(400).json({ error: 'contracts_manager_email must be a valid email address' });
    }
    email = normalizeOptionalEmail(raw);
  }

  let name: string | null | undefined;
  if (hasName) {
    const raw = body.contracts_manager_name !== undefined ? body.contracts_manager_name : body.contractsManagerName;
    if (raw == null || String(raw).trim() === '') name = null;
    else name = String(raw).trim().slice(0, 120);
  }

  const c = await prisma.company.update({
    where: { id: existing.id },
    data: {
      ...(email !== undefined ? { contractsManagerEmail: email } : {}),
      ...(name !== undefined ? { contractsManagerName: name } : {}),
    },
  });
  res.json(S.company(c));
});

router.put('/:id', async (req: AuthedRequest, res) => {
  if (req.userRole !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const name = req.body?.name;
  const c = await prisma.company.update({
    where: { id: req.params.id },
    data: { name: name != null ? String(name) : undefined },
  });
  res.json(S.company(c));
});

router.patch('/:id/status', async (req: AuthedRequest, res) => {
  if (req.userRole !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const body = req.body ?? {};
  const c = await prisma.company.update({
    where: { id: req.params.id },
    data: {
      ...(body.is_active != null && { isActive: Boolean(body.is_active) }),
      ...(body.is_suspended != null && { isSuspended: Boolean(body.is_suspended) }),
      ...(body.is_archived != null && { isArchived: Boolean(body.is_archived) }),
    },
  });
  res.json(S.company(c));
});

router.get('/:id/admins', async (req: AuthedRequest, res) => {
  const company = await prisma.company.findUnique({ where: { id: req.params.id } });
  if (!company) return res.status(404).json({ error: 'Not found' });
  if (req.userRole !== 'superadmin') {
    const membership = await prisma.companyMembership.findUnique({
      where: { userId_companyId: { userId: req.userId!, companyId: req.params.id } },
    });
    if (!membership) return res.status(403).json({ error: 'Forbidden' });
  }
  const admins = await prisma.user.findMany({
    where: { companyId: req.params.id, role: 'admin' },
    orderBy: { createdAt: 'desc' },
  });
  res.json(admins.map(S.user));
});

router.post('/:id/admins', async (req: AuthedRequest, res) => {
  if (req.userRole !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const userId = String(req.body?.user_id ?? req.body?.userId ?? '').trim();
  if (!userId) return res.status(400).json({ error: 'user_id required' });
  const [company, user] = await Promise.all([
    prisma.company.findUnique({ where: { id: req.params.id } }),
    prisma.user.findUnique({ where: { id: userId } }),
  ]);
  if (!company) return res.status(404).json({ error: 'Not found' });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: 'admin', companyId: req.params.id },
  });
  await prisma.companyMembership.upsert({
    where: { userId_companyId: { userId, companyId: req.params.id } },
    create: { userId, companyId: req.params.id, role: 'admin' },
    update: { role: 'admin' },
  });
  invalidateAuthCache(user.id);
  res.json(S.user(updated));
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  if (req.userRole !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  await prisma.company.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

export default router;
