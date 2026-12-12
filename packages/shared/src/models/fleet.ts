export type FleetMovement = 'moving' | 'parked' | 'offline';

export type FleetProvider = 'quartix' | 'ram_tracking' | 'generic_webhook' | 'wex_esso';

export interface FleetDriver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
}

export interface FleetLiveVehicle {
  id: string;
  registration: string;
  make?: string;
  model?: string;
  nickname?: string;
  tracker_provider: 'none' | 'quartix' | 'ram_tracking' | 'generic_webhook';
  tracker_device_id?: string;
  ignition_on?: boolean;
  last_latitude?: number;
  last_longitude?: number;
  last_speed_mph?: number;
  last_heading?: number;
  last_location_at?: string;
  last_location_label?: string;
  movement: FleetMovement;
  online: boolean;
  assigned_user: FleetDriver | null;
}

export interface FleetLiveResponse {
  as_of: string;
  vehicles: FleetLiveVehicle[];
}

export interface FleetLocationPing {
  id: string;
  vehicle_id: string;
  latitude: number;
  longitude: number;
  speed_mph?: number;
  heading?: number;
  ignition_on?: boolean;
  address_label?: string;
  source: 'quartix' | 'ram_tracking' | 'webhook' | 'mobile_gps' | 'manual';
  recorded_at: string;
}

export interface FleetHistoryResponse {
  vehicle_id: string;
  from: string;
  to: string;
  pings: FleetLocationPing[];
}

export interface DriverPingPayload {
  latitude: number;
  longitude: number;
  speed_mph?: number;
  heading?: number;
  ignition_on?: boolean;
  address_label?: string;
  recorded_at?: string;
}

export interface FuelTransaction {
  id: string;
  vehicle_id?: string;
  registration?: string;
  driver_id?: string;
  driver_name?: string;
  card_number: string;
  provider: 'wex_esso' | 'manual' | 'csv_import';
  transaction_date: string;
  station_name?: string;
  station_postcode?: string;
  fuel_type?: string;
  litres?: number;
  net_amount_pence: number;
  vat_amount_pence?: number;
  gross_amount_pence: number;
  odometer_miles?: number;
  external_ref?: string;
  created_at: string;
}

export interface FuelTransactionList {
  transactions: FuelTransaction[];
  totals: {
    count: number;
    litres: number;
    net_amount_pence: number;
    vat_amount_pence: number;
    gross_amount_pence: number;
  };
}

export interface FuelTransactionWrite {
  vehicle_id?: string | null;
  driver_id?: string | null;
  card_number: string;
  provider?: 'wex_esso' | 'manual' | 'csv_import';
  transaction_date: string;
  station_name?: string | null;
  station_postcode?: string | null;
  fuel_type?: string | null;
  litres?: number | null;
  net_amount_pence: number;
  vat_amount_pence?: number | null;
  gross_amount_pence: number;
  odometer_miles?: number | null;
}

export interface FuelImportResult {
  imported: number;
  skipped: number;
  unmatched: number;
  errors?: { row: number; message: string }[];
}

export interface FleetIntegration {
  provider: FleetProvider;
  label: string;
  enabled: boolean;
  credentials_configured: boolean;
  status_label: string;
  message: string;
  api_base_url?: string;
  last_sync_at?: string;
  last_sync_status?: string;
  last_sync_error?: string;
  webhook_secret_set: boolean;
}

export interface FleetSyncResult {
  ok: true;
  results: { provider: string; status: string; message: string; accepted: number }[];
}

export interface BulkVehicleInput {
  registration: string;
  make?: string | null;
  model?: string | null;
  companyName?: string | null;
  trackerProvider?: 'none' | 'quartix' | 'ram_tracking' | 'generic_webhook';
  trackerDeviceId?: string | null;
  fuelCardNumber?: string | null;
  assignedDriverEmail?: string | null;
}

export interface BulkVehicleImportResult {
  created: number;
  updated: number;
  assigned: number;
  errors: { index: number; message: string }[];
  unmatched_drivers: string[];
}
