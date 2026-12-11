export type VariationStatus = 'submitted' | 'approved' | 'priced' | 'invoiced' | 'rejected';

export interface Variation {
  id: string;
  company_id: string;
  project_id: string;
  project_name?: string;
  job_number?: string;
  submitted_by_user_id: string;
  submitted_by_name?: string;
  reviewed_by_user_id?: string;
  variation_number: string;
  title: string;
  description: string;
  instructed_by?: string;
  labour_hours?: number;
  materials_summary?: string;
  estimated_value?: number;
  photo_urls: string[];
  client_signer_name?: string;
  has_client_signature?: boolean;
  client_signature_data?: string;
  client_signed_at?: string;
  status: VariationStatus;
  office_notes?: string;
  reviewed_at?: string;
  added_to_works?: boolean;
  added_to_works_at?: string;
  created_at: string;
  updated_at: string;
}

export interface VariationWritePayload {
  project_id: string;
  title: string;
  description: string;
  instructed_by?: string | null;
  labour_hours?: number | null;
  materials_summary?: string | null;
  estimated_value?: number | null;
  photo_urls?: string[];
  client_signer_name?: string | null;
  client_signature_data?: string | null;
}

export interface VariationStatusPayload {
  status?: VariationStatus;
  estimated_value?: number | null;
  office_notes?: string | null;
}
