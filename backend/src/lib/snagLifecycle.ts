/**
 * Snag status rules and the signed portal payload.
 * Kept free of Prisma so the lifecycle can be tested without a database.
 *
 * Status values match the other Prisma enums in this repo (lowercase).
 * open | in_progress | fixed | signed_off
 * low | medium | high | urgent
 */

export const SNAG_STATUSES = ['open', 'in_progress', 'fixed', 'signed_off'] as const;
export const SNAG_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export type SnagStatus = (typeof SNAG_STATUSES)[number];
export type SnagPriority = (typeof SNAG_PRIORITIES)[number];

export type SnagLifecycleAction = 'patch_status' | 'fix' | 'sign_off' | 'reopen';

export interface SnagSummary {
  open: number;
  inProgress: number;
  fixed: number;
  signedOff: number;
  total: number;
}

export interface SnagPortalSource {
  id: string;
  projectId: string;
  title: string;
  status: SnagStatus;
  priority: SnagPriority;
  location?: string | null;
  description?: string | null;
  raisedById?: string | null;
  assignedToId?: string | null;
  dueDate?: string | null;
  beforePhotoUrl?: string | null;
  afterPhotoUrl?: string | null;
  photoUrls?: string[] | null;
  fixedAt?: string | null;
  signedOffAt?: string | null;
  fixNotes?: string | null;
  signOffNotes?: string | null;
}

const MANAGER_ROLES = new Set(['admin', 'supervisor', 'superadmin']);
const DELETE_ROLES = new Set(['admin', 'superadmin']);

export function isSnagStatus(value: string): value is SnagStatus {
  return (SNAG_STATUSES as readonly string[]).includes(value);
}

export function isSnagPriority(value: string): value is SnagPriority {
  return (SNAG_PRIORITIES as readonly string[]).includes(value);
}

/** Office roles that can sign off or reopen a snag. Supervisor is the site manager. */
export function canManageSnagSignOff(role: string): boolean {
  return MANAGER_ROLES.has(role);
}

/** Delete is limited to company admins and the platform superadmin. */
export function canDeleteSnag(role: string): boolean {
  return DELETE_ROLES.has(role);
}

export function emptySnagSummary(): SnagSummary {
  return { open: 0, inProgress: 0, fixed: 0, signedOff: 0, total: 0 };
}

export function summarizeSnagStatuses(statuses: readonly SnagStatus[]): SnagSummary {
  const summary = emptySnagSummary();
  for (const status of statuses) {
    summary.total += 1;
    if (status === 'open') summary.open += 1;
    else if (status === 'in_progress') summary.inProgress += 1;
    else if (status === 'fixed') summary.fixed += 1;
    else summary.signedOff += 1;
  }
  return summary;
}

/** Snags that still need work on site. Used for open-count badges. */
export function snagOutstandingCount(summary: Pick<SnagSummary, 'open' | 'inProgress'>): number {
  return summary.open + summary.inProgress;
}

export type SnagTransition =
  | { ok: true; status: SnagStatus }
  | { ok: false; error: string };

/**
 * Allowed moves:
 * - patch_status: open <-> in_progress only. Fixed and signed-off use the dedicated actions.
 * - fix: open or in_progress -> fixed
 * - sign_off: fixed -> signed_off
 * - reopen: fixed or signed_off -> open
 */
export function transitionSnag(
  current: SnagStatus,
  action: SnagLifecycleAction,
  requested?: SnagStatus
): SnagTransition {
  if (action === 'fix') {
    if (current === 'fixed') return { ok: false, error: 'This snag is already marked fixed' };
    if (current === 'signed_off') return { ok: false, error: 'A signed-off snag must be reopened before it can be fixed again' };
    return { ok: true, status: 'fixed' };
  }

  if (action === 'sign_off') {
    if (current === 'signed_off') return { ok: false, error: 'This snag is already signed off' };
    if (current !== 'fixed') return { ok: false, error: 'Sign off a snag only after it has been marked fixed' };
    return { ok: true, status: 'signed_off' };
  }

  if (action === 'reopen') {
    if (current !== 'fixed' && current !== 'signed_off') {
      return { ok: false, error: 'Only a fixed or signed-off snag can be reopened' };
    }
    return { ok: true, status: 'open' };
  }

  const next = requested ?? current;
  if (!isSnagStatus(next)) return { ok: false, error: 'Invalid status' };
  if (next === current) return { ok: true, status: current };
  if (next === 'fixed' || next === 'signed_off') {
    return { ok: false, error: 'Use the fix or sign-off action to close a snag' };
  }
  if (current === 'fixed' || current === 'signed_off') {
    return { ok: false, error: 'Reopen this snag before changing its status' };
  }
  return { ok: true, status: next };
}

export interface NormalizedSnagPhotos {
  beforePhotoUrl: string | null;
  photoUrls: string[];
}

/**
 * Before photos live in photoUrls. beforePhotoUrl is the primary one
 * (the first list entry when a separate primary URL was not sent).
 */
export function normalizeBeforePhotos(
  beforePhotoUrl: string | null | undefined,
  photoUrls: readonly string[] | null | undefined
): NormalizedSnagPhotos {
  const urls: string[] = [];
  const push = (value: string | null | undefined) => {
    if (!value) return;
    const trimmed = value.trim();
    if (!trimmed || urls.includes(trimmed)) return;
    urls.push(trimmed);
  };
  push(beforePhotoUrl);
  for (const url of photoUrls ?? []) push(url);
  return {
    beforePhotoUrl: urls[0] ?? null,
    photoUrls: urls.slice(0, 12),
  };
}

/** Stable portal body. Blank optional fields are omitted. The secret never appears here. */
export function snagWebhookData(snag: SnagPortalSource): Record<string, unknown> {
  const data: Record<string, unknown> = {
    id: snag.id,
    projectId: snag.projectId,
    title: snag.title,
    status: snag.status,
    priority: snag.priority,
  };
  const text = (value: string | null | undefined) => {
    if (value == null) return undefined;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  };
  const location = text(snag.location);
  if (location) data.location = location;
  const description = text(snag.description);
  if (description) data.description = description;
  const raisedById = text(snag.raisedById);
  if (raisedById) data.raisedById = raisedById;
  const assignedToId = text(snag.assignedToId);
  if (assignedToId) data.assignedToId = assignedToId;
  const dueDate = text(snag.dueDate);
  if (dueDate) data.dueDate = dueDate;
  const beforePhotoUrl = text(snag.beforePhotoUrl);
  if (beforePhotoUrl) data.beforePhotoUrl = beforePhotoUrl;
  const afterPhotoUrl = text(snag.afterPhotoUrl);
  if (afterPhotoUrl) data.afterPhotoUrl = afterPhotoUrl;
  const photos = (snag.photoUrls ?? []).map((url) => url.trim()).filter((url) => url.length > 0);
  if (photos.length) data.photoUrls = photos;
  const fixedAt = text(snag.fixedAt);
  if (fixedAt) data.fixedAt = fixedAt;
  const signedOffAt = text(snag.signedOffAt);
  if (signedOffAt) data.signedOffAt = signedOffAt;
  const fixNotes = text(snag.fixNotes);
  if (fixNotes) data.fixNotes = fixNotes;
  const signOffNotes = text(snag.signOffNotes);
  if (signOffNotes) data.signOffNotes = signOffNotes;
  return data;
}

/** Keep the previous sign-off note and append the reopen reason. */
export function appendReopenNote(existing: string | null | undefined, reason: string | null | undefined): string | null {
  const previous = existing?.trim() || '';
  const next = reason?.trim() || '';
  if (!next) return previous || null;
  const line = `Reopened: ${next}`;
  if (!previous) return line;
  if (previous.endsWith(line)) return previous;
  return `${previous}\n${line}`;
}
