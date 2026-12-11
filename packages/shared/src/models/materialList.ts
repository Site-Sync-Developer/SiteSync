export type MaterialListStatus = 'submitted' | 'ordered' | 'delivered' | 'cancelled';
export type MaterialListPriority = 'normal' | 'urgent';

export const MATERIAL_UNITS = [
  'each',
  'bags',
  'm2',
  'lengths',
  'packs',
  'tonnes',
  'boxes',
  'litres',
  'rolls',
  'sheets',
] as const;

export interface MaterialListItem {
  id: string;
  material_list_id: string;
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
  sort_order: number;
}

export interface MaterialListItemInput {
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
}

export interface MaterialList {
  id: string;
  company_id: string;
  project_id: string;
  project_name?: string;
  project_job_number?: string;
  project_address?: string;
  submitted_by_user_id: string;
  submitted_by_name?: string;
  status: MaterialListStatus;
  priority: MaterialListPriority;
  needed_by?: string;
  /** Same instant as needed_by. Present so office clients can read Deliver by directly. */
  deliver_by?: string;
  /** AM, PM, or a clock time such as 14:30. */
  deliver_by_note?: string;
  deliver_by_label?: string;
  notes?: string;
  manager_notes?: string;
  emailed_to?: string;
  emailed_at?: string;
  created_at: string;
  updated_at: string;
  items: MaterialListItem[];
}

export interface MaterialListCreateInput {
  project_id: string;
  priority?: MaterialListPriority;
  needed_by?: string | null;
  deliver_by?: string | null;
  deliver_by_note?: string | null;
  notes?: string | null;
  items: MaterialListItemInput[];
}

export function materialListStatusLabel(status: MaterialListStatus): string {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'ordered':
      return 'Ordered';
    case 'delivered':
      return 'Delivered';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function materialListPriorityLabel(priority: MaterialListPriority): string {
  return priority === 'urgent' ? 'Urgent' : 'Normal';
}

/** Human label for the Deliver by day, plus an optional AM/PM or clock note. */
export function formatDeliverBy(iso?: string | null, note?: string | null, label?: string | null): string {
  if (label && label !== 'Not set') return label;
  const extra = note?.trim() || '';
  if (!iso && !extra) return 'Not set';
  let datePart = '';
  if (iso) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) {
      datePart = date.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  if (datePart && extra) return `${datePart}, ${extra}`;
  return datePart || extra || 'Not set';
}
