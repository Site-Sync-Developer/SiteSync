import type { ProjectRams } from '@prisma/client';
import { prisma } from '../db';

/** First active RAMS on the job that still requires this worker to sign the latest version. */
export async function findUnsignedRequiredRams(
  projectId: string,
  userId: string
): Promise<ProjectRams | null> {
  const required = await prisma.projectRams.findMany({
    where: { projectId, isActive: true, requireSignOffBeforeClockIn: true },
    orderBy: { createdAt: 'asc' },
  });
  if (required.length === 0) return null;

  const signed = await prisma.ramsSignOff.findMany({
    where: {
      userId,
      OR: required.map((rams) => ({ ramsId: rams.id, version: rams.version })),
    },
    select: { ramsId: true, version: true },
  });
  const signedKeys = new Set(signed.map((row) => `${row.ramsId}:${row.version}`));
  return required.find((rams) => !signedKeys.has(`${rams.id}:${rams.version}`)) ?? null;
}

/** Body returned by POST /api/timesheets when clock-in is blocked. */
export function ramsSignOffRequiredBody(rams: Pick<ProjectRams, 'id' | 'title' | 'version' | 'documentUrl' | 'summaryText'>) {
  return {
    error: 'RAMS sign-off required before clocking in',
    code: 'RAMS_SIGN_OFF_REQUIRED' as const,
    rams: {
      id: rams.id,
      title: rams.title,
      version: rams.version,
      documentUrl: rams.documentUrl,
      summaryText: rams.summaryText,
    },
  };
}
