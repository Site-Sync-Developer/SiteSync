import { Router } from 'express';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.use((req: AuthedRequest, res, next) => {
  if (req.userRole !== 'superadmin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
});

router.get('/summary', async (_req, res) => {
  const [companies, activeUsers, projects, incidents, pendingApprovals] = await Promise.all([
    prisma.company.count({ where: { isArchived: false } }),
    prisma.user.count({ where: { isActive: true } }),
    prisma.project.count({ where: { archived: false } }),
    prisma.incident.count(),
    prisma.jobCompletion.count({ where: { status: 'pending' } }),
  ]);
  res.json({
    companies,
    active_users: activeUsers,
    projects,
    incidents,
    pending_approvals: pendingApprovals,
  });
});

router.get('/incidents-overview', async (_req, res) => {
  const severe = await prisma.incident.findMany({
    where: {
      status: { not: 'resolved' },
      severity: { in: ['high', 'critical'] },
      user: { companyId: { not: null } },
    },
    include: {
      user: { select: { companyId: true, company: { select: { name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({
    severe_unresolved: severe.map((i) => ({
      id: i.id,
      description: i.description,
      severity: i.severity,
      status: i.status,
      company_id: i.user.companyId,
      company_name: i.user.company!.name,
      created_at: i.createdAt.toISOString(),
    })),
  });
});

router.get('/compliance-overview', async (_req, res) => {
  const records = await prisma.onboardingRecord.findMany({
    select: {
      completedAt: true,
      user: { select: { companyId: true, company: { select: { name: true } } } },
    },
  });
  const totals = new Map<string, { company_id: string; company_name: string; pending: number; completed: number }>();
  for (const record of records) {
    const companyId = record.user.companyId;
    if (!companyId) continue;
    const bucket =
      totals.get(companyId) ??
      { company_id: companyId, company_name: record.user.company!.name, pending: 0, completed: 0 };
    if (record.completedAt) bucket.completed += 1;
    else bucket.pending += 1;
    totals.set(companyId, bucket);
  }
  res.json({ by_company: Array.from(totals.values()) });
});

export default router;
