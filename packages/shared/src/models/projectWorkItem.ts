export type ProjectWorkItemStatus = 'pending' | 'in_progress' | 'completed';

export interface ProjectWorkItem {
  id: string;
  company_id: string;
  project_id: string;
  variation_id?: string;
  variation_number?: string;
  title: string;
  description?: string;
  status: ProjectWorkItemStatus;
  sort_order: number;
  added_by_user_id?: string;
  completed_by_user_id?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectWorkItemWrite {
  title: string;
  description?: string | null;
  sort_order?: number;
}

export interface ProjectWorkItemPatch {
  title?: string;
  description?: string | null;
  status?: ProjectWorkItemStatus;
  sort_order?: number;
}
