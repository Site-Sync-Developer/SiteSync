import type {
  User as PrismaUser,
  Company,
  Project,
  TimeEntry,
  Conversation,
  Message,
  Notification,
  JobCompletion,
  Incident,
  Document,
  OnboardingRecord,
  MaterialList,
  MaterialListItem,
  PlantLog,
  Variation,
  ProjectWorkItem,
  Snag,
} from '@prisma/client';
import { maskFuelCard } from '../services/fleetFuel/card';

/** iOS (ATS) refuses http:// images; upgrade any non-local http URL to https. */
function secureUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (/^http:\/\/(localhost|127\.|10\.|192\.168\.)/.test(url)) return url;
  return url.replace(/^http:\/\//, 'https://');
}

/** Columns list/detail responses actually return. Skips password hashes and push tokens. */
export const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  companyId: true,
  photoUrl: true,
  mustChangePassword: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function user(u: Pick<
  PrismaUser,
  | 'id'
  | 'email'
  | 'firstName'
  | 'lastName'
  | 'role'
  | 'companyId'
  | 'photoUrl'
  | 'mustChangePassword'
  | 'isActive'
  | 'lastLoginAt'
  | 'createdAt'
  | 'updatedAt'
>) {
  return {
    id: u.id,
    email: u.email,
    first_name: u.firstName,
    last_name: u.lastName,
    role: u.role,
    company_id: u.companyId,
    photo_url: secureUrl(u.photoUrl),
    must_change_password: u.mustChangePassword,
    is_active: u.isActive,
    last_login_at: u.lastLoginAt?.toISOString(),
    created_at: u.createdAt.toISOString(),
    updated_at: u.updatedAt.toISOString(),
  };
}

export function company(c: Company) {
  return {
    id: c.id,
    name: c.name,
    is_active: c.isActive,
    is_suspended: c.isSuspended,
    is_archived: c.isArchived,
    contracts_manager_email: c.contractsManagerEmail ?? null,
    contracts_manager_name: c.contractsManagerName ?? null,
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
  };
}

/** True when start_date is set and on or before today (UTC calendar day). Matches legacy _canBeActive. */
export function projectCanBeActive(startDate: Date | null | undefined): boolean {
  if (startDate == null) return false;
  const s = new Date(startDate);
  const startDay = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return startDay <= today;
}

export function project(p: Project) {
  return {
    id: p.id,
    name: p.name,
    job_number: p.jobNumber ?? undefined,
    company_id: p.companyId,
    address: p.address ?? undefined,
    latitude: p.latitude ?? undefined,
    longitude: p.longitude ?? undefined,
    allowed_radius_meters: p.allowedRadiusMeters,
    project_type: p.projectType,
    category: p.category ?? undefined,
    start_date: p.startDate?.toISOString(),
    can_be_active: projectCanBeActive(p.startDate),
    photo_urls: p.photoUrls ?? [],
    supervisor_id: p.supervisorId ?? undefined,
    assigned_staff_id: p.assignedStaffId ?? undefined,
    assigned_staff_ids: Array.from(
      new Set([...(p.assignedStaffIds ?? []), ...(p.assignedStaffId ? [p.assignedStaffId] : [])])
    ),
    created_by_user_id: p.createdByUserId ?? undefined,
    completed: p.completed,
    completed_at: p.completedAt?.toISOString(),
    archived: p.archived,
    archived_at: p.archivedAt?.toISOString(),
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
  };
}

export function timeEntry(t: TimeEntry) {
  return {
    id: t.id,
    user_id: t.userId,
    project_id: t.projectId,
    sign_in_at: t.signInAt.toISOString(),
    sign_out_at: t.signOutAt?.toISOString(),
    latitude_in: t.latitudeIn ?? undefined,
    longitude_in: t.longitudeIn ?? undefined,
    sign_in_address: t.signInAddress ?? undefined,
    arrived_at: t.arrivedAt?.toISOString(),
    arrival_latitude: t.arrivalLatitude ?? undefined,
    arrival_longitude: t.arrivalLongitude ?? undefined,
    arrival_address: t.arrivalAddress ?? undefined,
    travel_minutes: t.travelMinutes ?? undefined,
    travel_miles: t.travelMiles ?? undefined,
    latitude_out: t.latitudeOut ?? undefined,
    longitude_out: t.longitudeOut ?? undefined,
    sign_out_address: t.signOutAddress ?? undefined,
    accuracy_in: t.accuracyIn ?? undefined,
    accuracy_out: t.accuracyOut ?? undefined,
    distance_from_project_in_m: t.distanceFromProjectInM ?? undefined,
    distance_from_project_out_m: t.distanceFromProjectOutM ?? undefined,
    approved_by_user_id: t.approvedByUserId ?? undefined,
    approved_at: t.approvedAt?.toISOString(),
    created_at: t.createdAt.toISOString(),
    updated_at: t.updatedAt.toISOString(),
  };
}

export function message(m: Message) {
  return {
    id: m.id,
    conversation_id: m.conversationId,
    sender_id: m.senderId,
    content: m.content,
    attachment_url: m.attachmentUrl ?? undefined,
    read_by: m.readBy,
    created_at: m.createdAt.toISOString(),
  };
}

export function conversation(
  c: Conversation & { participants: { userId: string }[]; messages?: Message[] }
) {
  const base = {
    id: c.id,
    participants: c.participants.map((p) => p.userId),
    project_id: c.projectId ?? undefined,
    name: c.name ?? undefined,
    type: c.type,
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
  };
  if (c.messages?.length) {
    const last = c.messages[c.messages.length - 1];
    return { ...base, last_message: message(last) };
  }
  return base;
}

export function notification(n: Notification) {
  return {
    id: n.id,
    user_id: n.userId,
    title: n.title,
    body: n.body,
    type: n.type as 'info' | 'warning' | 'error' | 'success',
    action_route: n.actionRoute ?? undefined,
    action_params: n.actionParams ?? undefined,
    read: n.read,
    created_at: n.createdAt.toISOString(),
  };
}

export function materialListItem(item: MaterialListItem) {
  return {
    id: item.id,
    material_list_id: item.materialListId,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    notes: item.notes ?? undefined,
    sort_order: item.sortOrder,
  };
}

export function deliverByLabel(neededBy: Date | null | undefined, note: string | null | undefined): string {
  const extra = note?.trim() || '';
  if (!neededBy && !extra) return 'Not set';
  const datePart = neededBy
    ? neededBy.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Europe/London',
      })
    : '';
  if (datePart && extra) return `${datePart}, ${extra}`;
  return datePart || extra;
}

export function materialList(
  list: MaterialList & {
    items?: MaterialListItem[];
    project?: { name: string; jobNumber: string | null; address: string | null } | null;
    submittedBy?: { firstName: string; lastName: string } | null;
  }
) {
  const submittedByName = list.submittedBy
    ? `${list.submittedBy.firstName} ${list.submittedBy.lastName}`.trim()
    : undefined;
  return {
    id: list.id,
    company_id: list.companyId,
    project_id: list.projectId,
    project_name: list.project?.name,
    project_job_number: list.project?.jobNumber ?? undefined,
    project_address: list.project?.address ?? undefined,
    submitted_by_user_id: list.submittedByUserId,
    submitted_by_name: submittedByName || undefined,
    status: list.status,
    priority: list.priority,
    needed_by: list.neededBy?.toISOString(),
    deliver_by: list.neededBy?.toISOString(),
    deliver_by_note: list.deliverByNote ?? undefined,
    deliver_by_label: deliverByLabel(list.neededBy, list.deliverByNote),
    notes: list.notes ?? undefined,
    manager_notes: list.managerNotes ?? undefined,
    emailed_to: list.emailedTo ?? undefined,
    emailed_at: list.emailedAt?.toISOString(),
    created_at: list.createdAt.toISOString(),
    updated_at: list.updatedAt.toISOString(),
    items: (list.items ?? []).map(materialListItem),
  };
}

/** Socket and portal webhook body. `deliverBy` is listed first so office systems can read it directly. */
export function materialListEventPayload(
  list: Parameters<typeof materialList>[0]
) {
  const data = materialList(list);
  return {
    deliverBy: data.deliver_by ?? null,
    deliverByNote: data.deliver_by_note ?? null,
    deliverByLabel: data.deliver_by_label,
    ...data,
  };
}

type VariationRow = Variation & {
  project?: { name: string; jobNumber: string | null } | null;
  submittedBy?: { firstName: string; lastName: string } | null;
};

export function variation(v: VariationRow, opts?: { includeSignature?: boolean }) {
  const submittedByName = v.submittedBy
    ? `${v.submittedBy.firstName} ${v.submittedBy.lastName}`.trim()
    : undefined;
  return {
    id: v.id,
    company_id: v.companyId,
    project_id: v.projectId,
    project_name: v.project?.name,
    job_number: v.project?.jobNumber ?? undefined,
    submitted_by_user_id: v.submittedByUserId,
    submitted_by_name: submittedByName || undefined,
    reviewed_by_user_id: v.reviewedByUserId ?? undefined,
    variation_number: v.variationNumber,
    title: v.title,
    description: v.description,
    instructed_by: v.instructedBy ?? undefined,
    labour_hours: v.labourHours ?? undefined,
    materials_summary: v.materialsSummary ?? undefined,
    estimated_value: v.estimatedValue ?? undefined,
    photo_urls: (v.photoUrls ?? []).map((url) => secureUrl(url) ?? url),
    client_signer_name: v.clientSignerName ?? undefined,
    has_client_signature: Boolean(v.clientSignatureData),
    client_signature_data: opts?.includeSignature ? v.clientSignatureData ?? undefined : undefined,
    client_signed_at: v.clientSignedAt?.toISOString(),
    status: v.status,
    office_notes: v.officeNotes ?? undefined,
    reviewed_at: v.reviewedAt?.toISOString(),
    added_to_works_at: v.addedToWorksAt?.toISOString(),
    added_to_works: Boolean(v.addedToWorksAt),
    created_at: v.createdAt.toISOString(),
    updated_at: v.updatedAt.toISOString(),
  };
}

export function projectWorkItem(item: ProjectWorkItem) {
  return {
    id: item.id,
    company_id: item.companyId,
    project_id: item.projectId,
    variation_id: item.variationId ?? undefined,
    variation_number: item.variationNumber ?? undefined,
    title: item.title,
    description: item.description ?? undefined,
    status: item.status,
    sort_order: item.sortOrder,
    added_by_user_id: item.addedByUserId ?? undefined,
    completed_by_user_id: item.completedByUserId ?? undefined,
    completed_at: item.completedAt?.toISOString(),
    created_at: item.createdAt.toISOString(),
    updated_at: item.updatedAt.toISOString(),
  };
}

export function jobCompletion(j: JobCompletion) {
  return {
    id: j.id,
    user_id: j.userId,
    project_id: j.projectId,
    description: j.description,
    photo_urls: j.photoUrls,
    status: j.status,
    created_at: j.createdAt.toISOString(),
    updated_at: j.updatedAt.toISOString(),
  };
}

export function incident(i: Incident) {
  return {
    id: i.id,
    user_id: i.userId,
    project_id: i.projectId ?? undefined,
    description: i.description,
    severity: i.severity,
    photo_url: i.photoUrl ?? undefined,
    status: i.status,
    resolution_report: i.resolutionReport ?? undefined,
    resolution_photo_url: i.resolutionPhotoUrl ?? undefined,
    resolved_by_user_id: i.resolvedByUserId ?? undefined,
    resolved_at: i.resolvedAt?.toISOString(),
    created_at: i.createdAt.toISOString(),
    updated_at: i.updatedAt.toISOString(),
  };
}

export function document(d: Document) {
  return {
    id: d.id,
    user_id: d.userId,
    type: d.type,
    name: d.name,
    url: d.url,
    expiry_date: d.expiryDate?.toISOString(),
    verified: d.verified,
    created_at: d.createdAt.toISOString(),
    updated_at: d.updatedAt.toISOString(),
  };
}

type VehiclePerson = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
};

export type VehicleRow = {
  id: string;
  companyId: string;
  registration: string;
  make: string | null;
  model: string | null;
  nickname: string | null;
  fuelCardNumber: string | null;
  fuelCardProvider?: string | null;
  trackerId: string | null;
  trackerProvider?: string | null;
  trackerDeviceId?: string | null;
  lastLatitude?: number | null;
  lastLongitude?: number | null;
  lastSpeedMph?: number | null;
  lastHeading?: number | null;
  lastLocationAt?: Date | null;
  lastLocationLabel?: string | null;
  ignitionOn?: boolean | null;
  notes: string | null;
  isActive: boolean;
  assignedUserId: string | null;
  assignedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assignedUser?: VehiclePerson | null;
  /** Open handover row, if the query included it. Drives acknowledgement on the vehicle response. */
  assignmentHistory?: { acknowledgedAt: Date | null; conditionNotes: string | null }[];
};

function vehiclePerson(p: VehiclePerson) {
  return {
    id: p.id,
    first_name: p.firstName,
    last_name: p.lastName,
    email: p.email,
    role: p.role,
  };
}

export function vehicle(v: VehicleRow) {
  const open = v.assignmentHistory?.[0];
  const acknowledgedAt = open?.acknowledgedAt ?? null;
  return {
    id: v.id,
    company_id: v.companyId,
    registration: v.registration,
    make: v.make ?? undefined,
    model: v.model ?? undefined,
    nickname: v.nickname ?? undefined,
    fuel_card_number: v.fuelCardNumber ? maskFuelCard(v.fuelCardNumber) : undefined,
    fuel_card_provider: v.fuelCardProvider ?? undefined,
    tracker_id: v.trackerId ?? undefined,
    tracker_provider: v.trackerProvider ?? 'none',
    tracker_device_id: v.trackerDeviceId ?? undefined,
    last_latitude: v.lastLatitude ?? undefined,
    last_longitude: v.lastLongitude ?? undefined,
    last_speed_mph: v.lastSpeedMph ?? undefined,
    last_heading: v.lastHeading ?? undefined,
    last_location_at: v.lastLocationAt?.toISOString(),
    last_location_label: v.lastLocationLabel ?? undefined,
    ignition_on: v.ignitionOn ?? undefined,
    notes: v.notes ?? undefined,
    is_active: v.isActive,
    assigned_user_id: v.assignedUserId ?? undefined,
    assigned_at: v.assignedAt?.toISOString(),
    assigned_user: v.assignedUser ? vehiclePerson(v.assignedUser) : null,
    responsibility_acknowledged: Boolean(acknowledgedAt),
    acknowledged_at: acknowledgedAt ? acknowledgedAt.toISOString() : null,
    condition_notes: open?.conditionNotes ?? null,
    created_at: v.createdAt.toISOString(),
    updated_at: v.updatedAt.toISOString(),
  };
}

export type VehicleHistoryRow = {
  id: string;
  companyId: string;
  vehicleId: string;
  userId: string;
  assignedByUserId: string | null;
  assignedAt: Date;
  unassignedAt: Date | null;
  notes: string | null;
  acknowledgedAt: Date | null;
  conditionNotes: string | null;
  user: VehiclePerson;
  assignedBy: VehiclePerson | null;
};

export function vehicleAssignment(h: VehicleHistoryRow) {
  return {
    id: h.id,
    company_id: h.companyId,
    vehicle_id: h.vehicleId,
    user_id: h.userId,
    assigned_by_user_id: h.assignedByUserId ?? undefined,
    assigned_at: h.assignedAt.toISOString(),
    unassigned_at: h.unassignedAt?.toISOString(),
    notes: h.notes ?? undefined,
    acknowledged_at: h.acknowledgedAt ? h.acknowledgedAt.toISOString() : null,
    condition_notes: h.conditionNotes ?? null,
    user: vehiclePerson(h.user),
    assigned_by: h.assignedBy ? vehiclePerson(h.assignedBy) : null,
  };
}

type OnboardingWithUser = OnboardingRecord & {
  lastReminderAt?: Date | null;
  user?: { firstName: string; lastName: string; email: string; role: string };
};

export function onboardingRecord(o: OnboardingWithUser) {
  const base = {
    id: o.id,
    user_id: o.userId,
    status: o.status,
    completed_at: o.completedAt?.toISOString(),
    last_reminder_at: o.lastReminderAt?.toISOString(),
    new_starter: o.newStarter ?? undefined,
    qualifications: o.qualifications ?? undefined,
    policies: o.policies ?? undefined,
    cis: o.cis ?? undefined,
    created_at: o.createdAt.toISOString(),
    updated_at: o.updatedAt.toISOString(),
  };
  if (o.user) {
    return {
      ...base,
      user_email: o.user.email,
      user_name: `${o.user.firstName} ${o.user.lastName}`.trim(),
      user_role: o.user.role,
    };
  }
  return base;
}

type PlantLogWithRefs = PlantLog & {
  project?: { name: string; jobNumber: string | null } | null;
  responsibleUser?: { firstName: string; lastName: string } | null;
};

export function plantLog(p: PlantLogWithRefs) {
  const responsibleName = p.responsibleUser
    ? `${p.responsibleUser.firstName} ${p.responsibleUser.lastName}`.trim()
    : undefined;
  return {
    id: p.id,
    company_id: p.companyId,
    project_id: p.projectId,
    project_name: p.project?.name,
    job_number: p.project?.jobNumber ?? undefined,
    logged_by_user_id: p.loggedByUserId,
    responsible_user_id: p.responsibleUserId ?? undefined,
    responsible_user_name: responsibleName || undefined,
    hire_responsible_user_id: p.ownership === 'hired' ? p.responsibleUserId ?? undefined : undefined,
    hire_responsible_user_name: p.ownership === 'hired' ? responsibleName || undefined : undefined,
    name: p.name,
    category: p.category ?? undefined,
    ownership: p.ownership,
    asset_tag_or_serial: p.assetTagOrSerial ?? undefined,
    quantity: p.quantity,
    supplier_name: p.supplierName ?? undefined,
    hire_reference: p.hireReference ?? undefined,
    daily_rate: p.dailyRate ?? undefined,
    on_site_at: p.onSiteAt.toISOString(),
    expected_off_hire_at: p.expectedOffHireAt?.toISOString(),
    off_hire_requested_at: p.offHireRequestedAt?.toISOString(),
    off_hired_at: p.offHiredAt?.toISOString(),
    off_hire_reference: p.offHireReference ?? undefined,
    status: p.status,
    notes: p.notes ?? undefined,
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
  };
}

type SnagPerson = { id: string; firstName: string; lastName: string };

function snagPerson(user: SnagPerson | null | undefined) {
  if (!user) return undefined;
  const name = `${user.firstName} ${user.lastName}`.trim();
  return {
    id: user.id,
    first_name: user.firstName,
    last_name: user.lastName,
    name: name || undefined,
  };
}

export type SnagWithRefs = Snag & {
  project?: { id: string; name: string; jobNumber: string | null; address: string | null } | null;
  raisedBy?: SnagPerson | null;
  assignedTo?: SnagPerson | null;
  fixedBy?: SnagPerson | null;
  signedOffBy?: SnagPerson | null;
};

export function snag(row: SnagWithRefs) {
  const raised = snagPerson(row.raisedBy);
  const assigned = snagPerson(row.assignedTo);
  const fixed = snagPerson(row.fixedBy);
  const signed = snagPerson(row.signedOffBy);
  const photoUrls = (row.photoUrls ?? []).map((url) => secureUrl(url) ?? url);
  return {
    id: row.id,
    company_id: row.companyId,
    project_id: row.projectId,
    project: row.project
      ? {
          id: row.project.id,
          name: row.project.name,
          job_number: row.project.jobNumber ?? undefined,
          address: row.project.address ?? undefined,
        }
      : undefined,
    project_name: row.project?.name,
    job_number: row.project?.jobNumber ?? undefined,
    title: row.title,
    description: row.description ?? undefined,
    location: row.location ?? undefined,
    priority: row.priority,
    status: row.status,
    before_photo_url: secureUrl(row.beforePhotoUrl),
    photo_urls: photoUrls,
    after_photo_url: secureUrl(row.afterPhotoUrl),
    raised_by_id: row.raisedById,
    raised_by: raised,
    raised_by_name: raised?.name,
    assigned_to_id: row.assignedToId ?? undefined,
    assigned_to: assigned,
    assigned_to_name: assigned?.name,
    due_date: row.dueDate?.toISOString(),
    fixed_at: row.fixedAt?.toISOString(),
    fixed_by_id: row.fixedById ?? undefined,
    fixed_by: fixed,
    fixed_by_name: fixed?.name,
    fix_notes: row.fixNotes ?? undefined,
    signed_off_at: row.signedOffAt?.toISOString(),
    signed_off_by_id: row.signedOffById ?? undefined,
    signed_off_by: signed,
    signed_off_by_name: signed?.name,
    sign_off_notes: row.signOffNotes ?? undefined,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}
