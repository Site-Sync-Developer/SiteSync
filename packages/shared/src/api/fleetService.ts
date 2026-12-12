import axiosInstance from './axiosInstance';
import type {
  DriverPingPayload,
  FleetHistoryResponse,
  FleetIntegration,
  FleetLiveResponse,
  FleetSyncResult,
  FuelImportResult,
  FuelTransaction,
  FuelTransactionList,
  FuelTransactionWrite,
} from '../models/fleet';

export const fleetService = {
  async live(): Promise<FleetLiveResponse> {
    const { data } = await axiosInstance.get<FleetLiveResponse>('/fleet/tracking/live');
    return data;
  },

  async history(vehicleId: string, params?: { from?: string; to?: string }): Promise<FleetHistoryResponse> {
    const { data } = await axiosInstance.get<FleetHistoryResponse>(`/fleet/vehicles/${vehicleId}/history`, {
      params,
    });
    return data;
  },

  async ping(vehicleId: string, body: DriverPingPayload): Promise<DriverPingPayload & { vehicle_id: string; source: string; recorded_at: string }> {
    const { data } = await axiosInstance.post(`/fleet/vehicles/${vehicleId}/ping`, body);
    return data;
  },

  async sync(provider?: string): Promise<FleetSyncResult> {
    const { data } = await axiosInstance.post<FleetSyncResult>('/fleet/tracking/sync', provider ? { provider } : {});
    return data;
  },

  async fuelTransactions(params?: {
    vehicleId?: string;
    driverId?: string;
    from?: string;
    to?: string;
  }): Promise<FuelTransactionList> {
    const { data } = await axiosInstance.get<FuelTransactionList>('/fleet/fuel-transactions', {
      params: {
        vehicle_id: params?.vehicleId,
        driver_id: params?.driverId,
        from: params?.from,
        to: params?.to,
      },
    });
    return data;
  },

  async createFuelTransaction(body: FuelTransactionWrite): Promise<FuelTransaction> {
    const { data } = await axiosInstance.post<FuelTransaction>('/fleet/fuel-transactions', body);
    return data;
  },

  async importFuelCsv(csv: string): Promise<FuelImportResult> {
    const { data } = await axiosInstance.post<FuelImportResult>('/fleet/fuel-transactions/import-csv', { csv });
    return data;
  },

  async integrations(): Promise<FleetIntegration[]> {
    const { data } = await axiosInstance.get<FleetIntegration[]>('/fleet/integrations');
    return data;
  },

  async updateIntegration(
    provider: FleetIntegration['provider'],
    body: { enabled?: boolean; api_base_url?: string | null; webhook_secret?: string; clear_webhook_secret?: boolean }
  ): Promise<FleetIntegration> {
    const { data } = await axiosInstance.patch<FleetIntegration>(`/fleet/integrations/${provider}`, body);
    return data;
  },
};
