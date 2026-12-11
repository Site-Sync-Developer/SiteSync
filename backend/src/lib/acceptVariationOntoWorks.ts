import type { Prisma, PrismaClient, VariationStatus } from '@prisma/client';

const ACCEPTED: VariationStatus[] = ['approved', 'priced', 'invoiced'];

type Tx = Prisma.TransactionClient;

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

export function statusAddsToWorks(status: VariationStatus): boolean {
  return ACCEPTED.includes(status);
}

/**
 * Place an agreed variation on the job works list once.
 * `variationId` is unique, so a second approval cannot create a duplicate item.
 * Returns true when this call is the one that adds it.
 */
export async function acceptVariationOntoWorks(
  tx: Tx,
  variation: {
    id: string;
    companyId: string;
    projectId: string;
    variationNumber: string;
    title: string;
    description: string;
    status: VariationStatus;
    addedToWorksAt: Date | null;
  },
  addedByUserId: string
): Promise<boolean> {
  if (!statusAddsToWorks(variation.status) || variation.addedToWorksAt) return false;

  const existing = await tx.projectWorkItem.findUnique({
    where: { variationId: variation.id },
    select: { id: true },
  });
  if (!existing) {
    const max = await tx.projectWorkItem.aggregate({
      where: { projectId: variation.projectId },
      _max: { sortOrder: true },
    });
    try {
      await tx.projectWorkItem.create({
        data: {
          companyId: variation.companyId,
          projectId: variation.projectId,
          variationId: variation.id,
          variationNumber: variation.variationNumber,
          title: variation.title,
          description: variation.description,
          sortOrder: (max._max.sortOrder ?? -1) + 1,
          addedByUserId,
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  await tx.variation.update({
    where: { id: variation.id },
    data: { addedToWorksAt: new Date() },
  });
  return true;
}

export async function projectStaffIds(prisma: PrismaClient, projectId: string): Promise<string[]> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { supervisorId: true, assignedStaffId: true, assignedStaffIds: true },
  });
  if (!project) return [];
  return Array.from(
    new Set(
      [
        project.supervisorId,
        project.assignedStaffId,
        ...(project.assignedStaffIds ?? []),
      ].filter((id): id is string => Boolean(id))
    )
  );
}
