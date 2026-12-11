import { createHmac } from 'crypto';

/**
 * Best-effort outbound events to the Staff4dshire Group Portal.
 * Delivery never throws and never blocks the API response. When
 * PORTAL_WEBHOOK_URL or PORTAL_WEBHOOK_SECRET is missing or blank, delivery is a no-op.
 */

const DEFAULT_TIMEOUT_MS = 5000;

export type PortalWebhookEvent =
  | 'project.created'
  | 'project.updated'
  | 'timesheet.created'
  | 'timesheet.updated'
  | 'material_list.created'
  | 'material_list.updated'
  | 'vehicle.updated'
  | 'variation.created'
  | 'variation.updated'
  | 'rams.updated'
  | 'ticket.updated'
  | 'plant_log.updated'
  | 'snag.created'
  | 'snag.updated'
  | 'snag.fixed'
  | 'snag.signed_off'
  | 'snag.reopened';

export interface PortalWebhookEnvelope {
  event: PortalWebhookEvent;
  companyId: string;
  data: Record<string, unknown>;
}

export interface PortalProjectSource {
  id: string;
  name: string;
  companyId: string;
  jobNumber?: string | null;
  address?: string | null;
  deletedAt?: Date | null;
  archived?: boolean | null;
  completed?: boolean | null;
}

export interface PortalTimesheetUser {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  companyId?: string | null;
}

export interface PortalTimesheetSource {
  id: string;
  userId: string;
  projectId: string;
  signInAt: Date;
  signOutAt?: Date | null;
  approvedAt?: Date | null;
  user?: PortalTimesheetUser | null;
}

export interface DeliverPortalWebhookOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  log?: (message: string) => void;
}

function trimmed(value: string | null | undefined): string | undefined {
  if (value == null) return undefined;
  const s = value.trim();
  return s.length ? s : undefined;
}

/** HMAC-SHA256 of the exact raw UTF-8 JSON body, as `sha256=<lowercase hex>`. */
export function signPortalWebhookBody(rawBody: string, secret: string): string {
  const hex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return `sha256=${hex}`;
}

/**
 * Project has no status, postcode, or client columns. `address` is the location.
 * Status is derived so archive, completion, and soft-delete are visible to the portal.
 */
export function projectPortalStatus(project: Pick<PortalProjectSource, 'deletedAt' | 'archived' | 'completed'>): string {
  if (project.deletedAt) return 'deleted';
  if (project.archived) return 'archived';
  if (project.completed) return 'completed';
  return 'active';
}

export function projectWebhookData(project: PortalProjectSource): Record<string, unknown> {
  const data: Record<string, unknown> = {
    id: project.id,
    name: project.name,
  };
  const jobNumber = trimmed(project.jobNumber);
  if (jobNumber) data.jobNumber = jobNumber;
  const address = trimmed(project.address);
  if (address) data.address = address;
  data.status = projectPortalStatus(project);
  if (project.deletedAt) data.deletedAt = project.deletedAt.toISOString();
  return data;
}

export function timesheetWebhookData(entry: PortalTimesheetSource): Record<string, unknown> {
  const data: Record<string, unknown> = {
    id: entry.id,
    userId: entry.userId,
    projectId: entry.projectId,
    signInAt: entry.signInAt.toISOString(),
  };
  if (entry.signOutAt) data.signOutAt = entry.signOutAt.toISOString();
  if (entry.approvedAt) data.approvedAt = entry.approvedAt.toISOString();
  const workerName = trimmed(
    `${entry.user?.firstName ?? ''} ${entry.user?.lastName ?? ''}`
  );
  if (workerName) data.workerName = workerName;
  const workerEmail = trimmed(entry.user?.email);
  if (workerEmail) data.workerEmail = workerEmail;
  return data;
}

function webhookConfig(env: NodeJS.ProcessEnv): { url: string; secret: string } | null {
  const url = trimmed(env.PORTAL_WEBHOOK_URL);
  const secret = trimmed(env.PORTAL_WEBHOOK_SECRET);
  if (!url || !secret) return null;
  return { url, secret };
}

function warnDelivery(log: (message: string) => void, event: string, detail: string): void {
  log(`[portal-webhook] ${event} delivery failed: ${detail}`);
}

/**
 * POST the envelope. Resolves on every outcome, including network errors and non-2xx responses.
 * The shared secret is used only to sign the body and is never written to logs.
 */
export async function deliverPortalWebhook(
  envelope: PortalWebhookEnvelope,
  options: DeliverPortalWebhookOptions = {}
): Promise<void> {
  const log = options.log ?? ((message: string) => console.warn(message));
  try {
    const config = webhookConfig(options.env ?? process.env);
    if (!config) return;

    const rawBody = JSON.stringify(envelope);
    const fetchImpl = options.fetchImpl ?? fetch;
    const response = await fetchImpl(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SiteSync-Signature': signPortalWebhookBody(rawBody, config.secret),
      },
      body: rawBody,
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });

    if (response.body && typeof response.body.cancel === 'function') {
      await response.body.cancel().catch(() => undefined);
    }

    if (!response.ok) {
      warnDelivery(log, envelope.event, `HTTP ${response.status}`);
    }
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    warnDelivery(log, envelope.event, detail);
  }
}

/** Schedule delivery after a successful DB write. Does not block the caller. */
export function schedulePortalWebhook(envelope: PortalWebhookEnvelope): void {
  void deliverPortalWebhook(envelope);
}

export function notifyProjectChange(
  event: 'project.created' | 'project.updated',
  project: PortalProjectSource
): void {
  const companyId = trimmed(project.companyId);
  if (!companyId) {
    console.warn(`[portal-webhook] ${event} skipped: missing companyId`);
    return;
  }
  schedulePortalWebhook({
    event,
    companyId,
    data: projectWebhookData(project),
  });
}

export function notifyTimesheetChange(
  event: 'timesheet.created' | 'timesheet.updated',
  entry: PortalTimesheetSource,
  companyId?: string | null
): void {
  const resolved = trimmed(companyId) ?? trimmed(entry.user?.companyId);
  if (!resolved) {
    console.warn(`[portal-webhook] ${event} skipped: missing companyId`);
    return;
  }
  schedulePortalWebhook({
    event,
    companyId: resolved,
    data: timesheetWebhookData(entry),
  });
}

/** Vehicle assignment and driver sign-off events for the office portal. */
export function dispatchVehiclePortalWebhook(companyId: string, data: unknown): void {
  publishPortalWebhook('vehicle.updated', companyId, data);
}

/** Variation create/update events. Same envelope as the other portal events. */
export function dispatchPortalWebhook(
  event: PortalWebhookEvent,
  companyId: string,
  data: unknown
): void {
  publishPortalWebhook(event, companyId, data);
}

/**
 * Generic signed portal event. Used by material lists and later modules.
 * Same envelope, signature, and no-op rules as project and timesheet events.
 */
export function publishPortalWebhook(
  event: PortalWebhookEvent,
  companyId: string,
  data: unknown
): void {
  const resolved = trimmed(companyId);
  if (!resolved) {
    console.warn(`[portal-webhook] ${event} skipped: missing companyId`);
    return;
  }
  const payload =
    data != null && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : { value: data };
  schedulePortalWebhook({ event, companyId: resolved, data: payload });
}

/**
 * RAMS and ticket events. `data.company_id` is the company the portal should attribute.
 * Uses the same signed envelope as every other portal event.
 */
export function firePortalWebhook(event: string, data: unknown): void {
  const record =
    data != null && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : { value: data };
  const companyId =
    typeof record.company_id === 'string'
      ? record.company_id
      : typeof record.companyId === 'string'
        ? record.companyId
        : '';
  publishPortalWebhook(event as PortalWebhookEvent, companyId, record);
}
