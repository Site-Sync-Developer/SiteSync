import type { Prisma, PrismaClient } from '@prisma/client';
import type { Server as IoServer } from 'socket.io';
import { createNotification } from '../lib/createNotification';
import { sendMail } from '../lib/mail';

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const LONDON = 'Europe/London';

type ReminderRow = Prisma.PlantLogGetPayload<{
  include: {
    project: { select: { id: true; name: true; jobNumber: true } };
    responsibleUser: {
      select: { id: true; firstName: true; lastName: true; email: true; isActive: true; deletedAt: true };
    };
  };
}>;

export type FridayReminderResult = {
  reminded: number;
  companies: number;
  skippedSchedule: boolean;
};

function londonParts(date: Date): { weekday: string; hour: number; dateKey: string } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((part) => [part.type, part.value]));
  const hour = Number(parts.hour);
  return {
    weekday: parts.weekday ?? '',
    hour: Number.isFinite(hour) ? hour % 24 : 0,
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

/** Friday in London, at or after 09:00. Later the same Friday still qualifies so a restart is not missed. */
export function isFridayOffHireWindow(now = new Date()): boolean {
  const parts = londonParts(now);
  return parts.weekday === 'Friday' && parts.hour >= 9;
}

function remindedToday(sentAt: Date | null, now: Date): boolean {
  if (!sentAt) return false;
  return londonParts(sentAt).dateKey === londonParts(now).dateKey;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jobLabel(project: { name: string; jobNumber: string | null }): string {
  return project.jobNumber ? `${project.name} (${project.jobNumber})` : project.name;
}

function formatOffHire(date: Date | null): string {
  if (!date) return 'not set';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: LONDON,
  });
}

function personName(user: { firstName: string; lastName: string } | null): string {
  if (!user) return '';
  return `${user.firstName} ${user.lastName}`.trim();
}

function plantLine(row: ReminderRow): string {
  const who = personName(row.responsibleUser) || 'no one named responsible for the hire';
  const supplier = row.supplierName ? `, supplier ${row.supplierName}` : '';
  const hireRef = row.hireReference ? `, hire ref ${row.hireReference}` : '';
  return `${row.name} on ${jobLabel(row.project)}${supplier}${hireRef}, expected off-hire ${formatOffHire(row.expectedOffHireAt)}. Responsible for hire: ${who}.`;
}

async function officeRecipients(prisma: PrismaClient, companyId: string) {
  const memberships = await prisma.companyMembership.findMany({
    where: { companyId, role: { in: ['admin', 'supervisor'] } },
    select: { userId: true },
  });
  const memberIds = memberships.map((membership) => membership.userId);
  return prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      OR: [
        { companyId, role: { in: ['admin', 'supervisor'] } },
        ...(memberIds.length ? [{ id: { in: memberIds } }] : []),
      ],
    },
    select: { id: true, email: true, firstName: true },
  });
}

async function claimRow(prisma: PrismaClient, row: ReminderRow, now: Date): Promise<boolean> {
  const claimed = await prisma.plantLog.updateMany({
    where: { id: row.id, lastFridayReminderSentAt: row.lastFridayReminderSentAt },
    data: { lastFridayReminderSentAt: now },
  });
  return claimed.count === 1;
}

async function restoreStamp(prisma: PrismaClient, row: ReminderRow): Promise<void> {
  await prisma.plantLog.update({
    where: { id: row.id },
    data: { lastFridayReminderSentAt: row.lastFridayReminderSentAt },
  });
}

async function notifyResponsible(prisma: PrismaClient, io: IoServer | undefined, row: ReminderRow): Promise<void> {
  const user = row.responsibleUser;
  if (!user || !user.isActive || user.deletedAt) return;
  const title = 'Off hire if needed';
  const body = `${plantLine(row)} Check whether it can come off hire before the weekend.`;
  await createNotification(prisma, io, {
    userId: user.id,
    title,
    body,
    type: 'warning',
    actionRoute: 'PlantLog',
    actionParams: { projectId: row.projectId },
  });
  if (!user.email) return;
  await sendMail({
    to: user.email,
    subject: `Off hire if needed: ${row.name} — ${row.project.name}`,
    text: body,
    html: `<p>${escapeHtml(body)}</p>`,
  });
}

async function notifyOffice(
  prisma: PrismaClient,
  io: IoServer | undefined,
  companyId: string,
  rows: ReminderRow[]
): Promise<void> {
  if (!rows.length) return;
  const recipients = await officeRecipients(prisma, companyId);
  const lines = rows.map((row) => plantLine(row));
  const title = 'Friday off-hire check';
  const intro = `${rows.length} hired item${rows.length === 1 ? '' : 's'} still on site. Check whether they can be called off hire before the weekend.`;
  const preview = lines.slice(0, 4).join('\n');
  const more = lines.length > 4 ? `\n+ ${lines.length - 4} more in the email.` : '';
  const notificationBody = `${intro}\n${preview}${more}`;
  const text = [intro, '', ...lines].join('\n');
  const html = `<p>${escapeHtml(intro)}</p><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
  const projectIds = new Set(rows.map((row) => row.projectId));
  const actionParams = projectIds.size === 1 ? { projectId: rows[0].projectId } : undefined;

  for (const recipient of recipients) {
    try {
      await createNotification(prisma, io, {
        userId: recipient.id,
        title,
        body: notificationBody,
        type: 'warning',
        actionRoute: 'PlantLog',
        actionParams,
      });
    } catch (err) {
      console.error('[plant-friday] office notification failed', err);
    }
    if (!recipient.email) continue;
    try {
      await sendMail({
        to: recipient.email,
        subject: `Friday off-hire check: ${rows.length} hired item${rows.length === 1 ? '' : 's'}`,
        text,
        html,
      });
    } catch (err) {
      console.error('[plant-friday] office email failed', err);
    }
  }
}

/**
 * Remind the person responsible for each active hire, plus a company summary for admins and supervisors.
 * Rows already stamped today (Europe/London) are skipped, so a restart does not send the Friday reminder twice.
 */
export async function runPlantFridayOffHireReminders(
  prisma: PrismaClient,
  io: IoServer | undefined,
  options?: { ignoreSchedule?: boolean; now?: Date; companyId?: string }
): Promise<FridayReminderResult> {
  const now = options?.now ?? new Date();
  if (!options?.ignoreSchedule && !isFridayOffHireWindow(now)) {
    return { reminded: 0, companies: 0, skippedSchedule: true };
  }

  const rows = await prisma.plantLog.findMany({
    where: {
      ownership: 'hired',
      status: { in: ['on_site', 'off_hire_requested'] },
      project: { deletedAt: null },
      ...(options?.companyId ? { companyId: options.companyId } : {}),
    },
    include: {
      project: { select: { id: true, name: true, jobNumber: true } },
      responsibleUser: {
        select: { id: true, firstName: true, lastName: true, email: true, isActive: true, deletedAt: true },
      },
    },
    orderBy: [{ companyId: 'asc' }, { projectId: 'asc' }, { name: 'asc' }],
  });

  const due = rows.filter((row) => !remindedToday(row.lastFridayReminderSentAt, now));
  const remindedByCompany = new Map<string, ReminderRow[]>();

  for (const row of due) {
    const claimed = await claimRow(prisma, row, now);
    if (!claimed) continue;
    try {
      await notifyResponsible(prisma, io, row);
    } catch (err) {
      console.error('[plant-friday] responsible reminder failed', row.id, err);
      await restoreStamp(prisma, row).catch(() => undefined);
      continue;
    }
    const list = remindedByCompany.get(row.companyId) ?? [];
    list.push(row);
    remindedByCompany.set(row.companyId, list);
  }

  for (const [companyId, companyRows] of remindedByCompany) {
    await notifyOffice(prisma, io, companyId, companyRows);
  }

  const reminded = [...remindedByCompany.values()].reduce((sum, list) => sum + list.length, 0);
  if (reminded) {
    console.log(`[plant-friday] reminded ${reminded} hired item(s) across ${remindedByCompany.size} company(s)`);
  }
  return { reminded, companies: remindedByCompany.size, skippedSchedule: false };
}

/** Runs every 15 minutes. Sends on Friday from 09:00 Europe/London, once per plant per London day. */
export function startPlantFridayOffHireReminder(prisma: PrismaClient, io: IoServer | undefined): void {
  if (process.env.PLANT_FRIDAY_REMINDER_JOB?.trim().toLowerCase() === 'false') {
    console.log('[plant-friday] reminder job disabled');
    return;
  }

  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    void runPlantFridayOffHireReminders(prisma, io)
      .catch((err: unknown) => {
        console.error('[plant-friday]', err instanceof Error ? err.message : err);
      })
      .finally(() => {
        running = false;
      });
  };

  setInterval(tick, CHECK_INTERVAL_MS);
  setTimeout(tick, 15_000);
}
