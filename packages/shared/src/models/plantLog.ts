export type PlantOwnership = 'owned' | 'hired';
export type PlantLogStatus = 'on_site' | 'off_hire_requested' | 'off_hired' | 'returned';

export interface PlantLog {
  id: string;
  company_id: string;
  project_id: string;
  project_name?: string;
  job_number?: string;
  logged_by_user_id: string;
  responsible_user_id?: string;
  responsible_user_name?: string;
  /** Hired plant only: same person as responsible_user_id, the one who calls it off hire. */
  hire_responsible_user_id?: string;
  hire_responsible_user_name?: string;
  name: string;
  category?: string;
  ownership: PlantOwnership;
  asset_tag_or_serial?: string;
  quantity: number;
  supplier_name?: string;
  hire_reference?: string;
  daily_rate?: number;
  on_site_at: string;
  expected_off_hire_at?: string;
  off_hire_requested_at?: string;
  off_hired_at?: string;
  off_hire_reference?: string;
  status: PlantLogStatus;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export type PlantHireUrgency = 'overdue' | 'due_soon' | 'ok' | 'none';

const DUE_SOON_MS = 48 * 60 * 60 * 1000;

export function plantStatusLabel(status: PlantLogStatus): string {
  switch (status) {
    case 'on_site':
      return 'On site';
    case 'off_hire_requested':
      return 'Off-hire requested';
    case 'off_hired':
      return 'Off-hired';
    case 'returned':
      return 'Returned';
  }
}

export function plantOwnershipLabel(ownership: PlantOwnership): string {
  return ownership === 'owned' ? 'Owned' : 'Hired';
}

export function isActivePlantStatus(status: PlantLogStatus): boolean {
  return status === 'on_site' || status === 'off_hire_requested';
}

/** Hired kit still on site: overdue, due within 48 hours, or fine. */
export function plantHireUrgency(
  log: Pick<PlantLog, 'ownership' | 'status' | 'expected_off_hire_at'>,
  now = new Date()
): PlantHireUrgency {
  if (log.ownership !== 'hired' || !isActivePlantStatus(log.status) || !log.expected_off_hire_at) return 'none';
  const due = new Date(log.expected_off_hire_at);
  if (Number.isNaN(due.getTime())) return 'none';
  if (due.getTime() < now.getTime()) return 'overdue';
  if (due.getTime() <= now.getTime() + DUE_SOON_MS) return 'due_soon';
  return 'ok';
}

export function formatPlantDate(iso?: string): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** YYYY-MM-DD from a date input, stored as the end of that local day. */
export function plantDateInputToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 23, 59, 59, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.toISOString();
}

export function plantDateInputValue(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
