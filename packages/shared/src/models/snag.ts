export type SnagStatus = 'open' | 'in_progress' | 'fixed' | 'signed_off';
export type SnagPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface SnagPerson {
  id: string;
  first_name: string;
  last_name: string;
  name?: string;
}

export interface SnagProject {
  id: string;
  name: string;
  job_number?: string;
  address?: string;
}

export interface Snag {
  id: string;
  company_id: string;
  project_id: string;
  project?: SnagProject;
  project_name?: string;
  job_number?: string;
  title: string;
  description?: string;
  location?: string;
  priority: SnagPriority;
  status: SnagStatus;
  before_photo_url?: string;
  photo_urls: string[];
  after_photo_url?: string;
  raised_by_id: string;
  raised_by?: SnagPerson;
  raised_by_name?: string;
  assigned_to_id?: string;
  assigned_to?: SnagPerson;
  assigned_to_name?: string;
  due_date?: string;
  fixed_at?: string;
  fixed_by_id?: string;
  fixed_by?: SnagPerson;
  fixed_by_name?: string;
  fix_notes?: string;
  signed_off_at?: string;
  signed_off_by_id?: string;
  signed_off_by?: SnagPerson;
  signed_off_by_name?: string;
  sign_off_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface SnagSummary {
  open: number;
  inProgress: number;
  fixed: number;
  signedOff: number;
  total: number;
}

export interface SnagListResponse {
  snags: Snag[];
  summary: SnagSummary;
}

export interface SnagCreateInput {
  project_id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  priority?: SnagPriority;
  before_photo_url?: string | null;
  photo_urls?: string[];
  assigned_to_id?: string | null;
  due_date?: string | null;
}

export interface SnagUpdateInput {
  title?: string;
  description?: string | null;
  location?: string | null;
  priority?: SnagPriority;
  status?: SnagStatus;
  assigned_to_id?: string | null;
  due_date?: string | null;
  before_photo_url?: string | null;
  photo_urls?: string[];
  after_photo_url?: string | null;
}

export const SNAG_STATUSES: SnagStatus[] = ['open', 'in_progress', 'fixed', 'signed_off'];
export const SNAG_PRIORITIES: SnagPriority[] = ['low', 'medium', 'high', 'urgent'];

export function snagStatusLabel(status: SnagStatus): string {
  switch (status) {
    case 'open':
      return 'Open';
    case 'in_progress':
      return 'In progress';
    case 'fixed':
      return 'Fixed';
    case 'signed_off':
      return 'Signed off';
  }
}

export function snagPriorityLabel(priority: SnagPriority): string {
  switch (priority) {
    case 'low':
      return 'Low';
    case 'medium':
      return 'Medium';
    case 'high':
      return 'High';
    case 'urgent':
      return 'Urgent';
  }
}

/** Open and in-progress snags still need work on site. */
export function snagOutstandingCount(summary: Pick<SnagSummary, 'open' | 'inProgress'>): number {
  return summary.open + summary.inProgress;
}

export type SnagStaffFilter = 'open' | 'fixed' | 'all';

/** Staff list filter: Open is not yet fixed. Fixed includes signed-off snags. */
export function snagMatchesStaffFilter(status: SnagStatus, filter: SnagStaffFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'open') return status === 'open' || status === 'in_progress';
  return status === 'fixed' || status === 'signed_off';
}
