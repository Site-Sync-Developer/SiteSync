export interface Company {
  id: string;
  name: string;
  is_active: boolean;
  is_suspended: boolean;
  is_archived: boolean;
  contracts_manager_email?: string | null;
  contracts_manager_name?: string | null;
  created_at: string;
  updated_at: string;
}
