import type { UserRole } from './user';

export interface VehicleDriver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: UserRole;
}

/** Company vehicle plus the driver currently responsible for it. */
export interface Vehicle {
  id: string;
  company_id: string;
  registration: string;
  make?: string;
  model?: string;
  nickname?: string;
  fuel_card_number?: string;
  fuel_card_provider?: string;
  tracker_id?: string;
  tracker_provider?: 'none' | 'quartix' | 'ram_tracking' | 'generic_webhook';
  tracker_device_id?: string;
  last_latitude?: number;
  last_longitude?: number;
  last_speed_mph?: number;
  last_heading?: number;
  last_location_at?: string;
  last_location_label?: string;
  ignition_on?: boolean;
  notes?: string;
  is_active: boolean;
  assigned_user_id?: string;
  assigned_at?: string;
  assigned_user: VehicleDriver | null;
  /** True once the current driver has signed off responsibility. */
  responsibility_acknowledged: boolean;
  acknowledged_at: string | null;
  condition_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleAssignment {
  id: string;
  company_id: string;
  vehicle_id: string;
  user_id: string;
  assigned_by_user_id?: string;
  assigned_at: string;
  unassigned_at?: string;
  notes?: string;
  acknowledged_at: string | null;
  condition_notes: string | null;
  user: VehicleDriver;
  assigned_by: VehicleDriver | null;
}

export interface VehicleWritePayload {
  registration?: string;
  make?: string | null;
  model?: string | null;
  nickname?: string | null;
  fuel_card_number?: string | null;
  tracker_id?: string | null;
  notes?: string | null;
  assigned_user_id?: string | null;
}
