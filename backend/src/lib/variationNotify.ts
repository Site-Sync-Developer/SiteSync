import type { Server as IoServer } from 'socket.io';
import { prisma } from '../db';
import { createNotification } from './createNotification';
import { sendMail } from './mail';

type VariationMailInput = {
  companyId: string;
  projectId: string;
  variationId: string;
  submittedByUserId: string;
  variationNumber: string;
  title: string;
  description: string;
  instructedBy: string | null;
  labourHours: number | null;
  materialsSummary: string | null;
  estimatedValue: number | null;
  clientSignerName: string | null;
  clientSignedAt: Date | null;
  hasSignature: boolean;
  jobNumber: string | null;
  jobName: string;
  submittedByName: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatMoney(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Not estimated';
  return `£${value.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatHours(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Not recorded';
  return String(value);
}

function signOffLine(input: VariationMailInput): string {
  if (input.clientSignedAt || input.hasSignature) {
    const who = input.clientSignerName?.trim() || 'client / site manager';
    const when = input.clientSignedAt
      ? ` on ${input.clientSignedAt.toLocaleString('en-GB', { timeZone: 'Europe/London' })}`
      : '';
    return `Signed by ${who}${when}`;
  }
  if (input.clientSignerName?.trim()) {
    return `Name recorded (${input.clientSignerName.trim()}); signature not captured`;
  }
  return 'Not signed';
}

function line(label: string, value: string): string {
  return `${label}: ${value}`;
}

/**
 * Email company admins and raise an in-app + Expo push for admins and supervisors.
 * Failures are logged. Callers should not await this before responding.
 */
export async function notifyOfficeOfVariation(
  io: IoServer | undefined,
  input: VariationMailInput
): Promise<void> {
  const members = await prisma.companyMembership.findMany({
    where: {
      companyId: input.companyId,
      role: { in: ['admin', 'supervisor'] },
      user: { isActive: true, deletedAt: null },
    },
    select: {
      role: true,
      user: { select: { id: true, email: true } },
    },
  });

  const seen = new Set<string>();
  const recipients = members.filter((m) => {
    if (m.user.id === input.submittedByUserId) return false;
    if (seen.has(m.user.id)) return false;
    seen.add(m.user.id);
    return true;
  });

  const jobRef = input.jobNumber?.trim() || 'Not set';
  const signOff = signOffLine(input);
  const text = [
    'A site variation has been submitted and needs pricing so the extra work is not left unbilled.',
    '',
    line('Job number', jobRef),
    line('Job name', input.jobName),
    line('Variation', input.variationNumber),
    line('Title', input.title),
    line('Description', input.description),
    line('Instructed by', input.instructedBy?.trim() || 'Not recorded'),
    line('Labour hours', formatHours(input.labourHours)),
    line('Materials', input.materialsSummary?.trim() || 'Not recorded'),
    line('Estimated value', formatMoney(input.estimatedValue)),
    line('Client sign-off', signOff),
    line('Submitted by', input.submittedByName),
    '',
    'Open Variations in the SiteSync Manager app to review photos, the signature, and set the value.',
  ].join('\n');

  const html = `<p>A site variation has been submitted and needs pricing so the extra work is not left unbilled.</p>
<ul>
<li><strong>Job number:</strong> ${escapeHtml(jobRef)}</li>
<li><strong>Job name:</strong> ${escapeHtml(input.jobName)}</li>
<li><strong>Variation:</strong> ${escapeHtml(input.variationNumber)}</li>
<li><strong>Title:</strong> ${escapeHtml(input.title)}</li>
<li><strong>Description:</strong> ${escapeHtml(input.description)}</li>
<li><strong>Instructed by:</strong> ${escapeHtml(input.instructedBy?.trim() || 'Not recorded')}</li>
<li><strong>Labour hours:</strong> ${escapeHtml(formatHours(input.labourHours))}</li>
<li><strong>Materials:</strong> ${escapeHtml(input.materialsSummary?.trim() || 'Not recorded')}</li>
<li><strong>Estimated value:</strong> ${escapeHtml(formatMoney(input.estimatedValue))}</li>
<li><strong>Client sign-off:</strong> ${escapeHtml(signOff)}</li>
<li><strong>Submitted by:</strong> ${escapeHtml(input.submittedByName)}</li>
</ul>
<p>Open Variations in the SiteSync Manager app to review photos, the signature, and set the value.</p>`;

  const subject = `Variation ${input.variationNumber} on ${input.jobNumber?.trim() || input.jobName}`;

  await Promise.all(
    recipients.map(async (member) => {
      const tasks: Promise<unknown>[] = [
        createNotification(prisma, io, {
          userId: member.user.id,
          title: `Variation ${input.variationNumber} submitted`,
          body: `${input.jobName}: ${input.title}`,
          type: 'info',
          actionRoute: 'Variations',
          actionParams: { variationId: input.variationId, projectId: input.projectId },
        }).catch((err: unknown) => {
          console.error('[variations] in-app notify failed', err);
        }),
      ];
      if (member.role === 'admin' && member.user.email) {
        tasks.push(
          sendMail({
            to: member.user.email,
            subject,
            text,
            html,
          }).catch((err: unknown) => {
            console.error('[variations] email failed', err);
            return false;
          })
        );
      }
      await Promise.all(tasks);
    })
  );
}

export async function notifySubmitterOfVariationUpdate(
  io: IoServer | undefined,
  params: {
    userId: string;
    variationId: string;
    variationNumber: string;
    projectId: string;
    jobName: string;
    status: string;
    officeNotes: string | null;
    addedToWorks?: boolean;
  }
): Promise<void> {
  const note = params.officeNotes?.trim();
  const added = Boolean(params.addedToWorks);
  const body = added
    ? `The office has agreed ${params.variationNumber} and added it to the works list on ${params.jobName}.`
    : note
      ? `${params.jobName} is now ${params.status}. Office note: ${note.slice(0, 180)}`
      : `${params.jobName} is now ${params.status}.`;
  const type = params.status === 'rejected' ? 'warning' : added || params.status === 'invoiced' ? 'success' : 'info';
  await createNotification(prisma, io, {
    userId: params.userId,
    title: added ? `Variation ${params.variationNumber} agreed` : `Variation ${params.variationNumber} updated`,
    body,
    type,
    actionRoute: added ? 'ProjectWorks' : 'Variations',
    actionParams: added
      ? { projectId: params.projectId, projectName: params.jobName }
      : { variationId: params.variationId },
  });
}
