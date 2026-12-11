export interface RamsSignOff {
  id: string;
  rams_id: string;
  project_id: string;
  user_id: string;
  version: number;
  signed_at: string;
  signer_name: string;
  signature_data?: string | null;
  user?: RamsPerson;
}

export interface RamsPerson {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
}

/** Active job RAMS returned by GET /api/rams. */
export interface ProjectRams {
  id: string;
  company_id: string;
  project_id: string;
  title: string;
  document_url?: string | null;
  summary_text?: string | null;
  version: number;
  require_sign_off_before_clock_in: boolean;
  is_active: boolean;
  uploaded_by_user_id: string;
  created_at: string;
  updated_at: string;
  signed_by_me: boolean;
  my_sign_off: RamsSignOff | null;
  /** Present for admins and supervisors. */
  sign_offs?: RamsSignOff[];
  /** Assigned people who have not signed the current version. Present for admins and supervisors. */
  unsigned_users?: RamsPerson[];
}

export interface RamsListResponse {
  rams: ProjectRams[];
}

/** 409 body from POST /api/timesheets when the latest RAMS is unsigned. */
export interface RamsSignOffRequired {
  error: string;
  code: 'RAMS_SIGN_OFF_REQUIRED';
  rams: {
    id: string;
    title: string;
    version: number;
    documentUrl?: string | null;
    summaryText?: string | null;
  };
}

export interface RamsWritePayload {
  id?: string;
  project_id: string;
  title: string;
  document_url?: string | null;
  summary_text?: string | null;
  require_sign_off_before_clock_in?: boolean;
  is_active?: boolean;
  /** When updating, false keeps the current version (used for the clock-in toggle alone). */
  bump_version?: boolean;
}
