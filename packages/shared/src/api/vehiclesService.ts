import axiosInstance from './axiosInstance';
import type { BulkVehicleImportResult, BulkVehicleInput } from '../models/fleet';
import type { Vehicle, VehicleAssignment, VehicleWritePayload } from '../models/vehicle';

export const vehiclesService = {
  async list(params?: { user_id?: string }): Promise<Vehicle[]> {
    const { data } = await axiosInstance.get<Vehicle[]>('/vehicles', {
      params: params?.user_id ? { user_id: params.user_id } : undefined,
    });
    return data;
  },

  async create(payload: VehicleWritePayload): Promise<Vehicle> {
    const { data } = await axiosInstance.post<Vehicle>('/vehicles', payload);
    return data;
  },

  async update(id: string, payload: VehicleWritePayload): Promise<Vehicle> {
    const { data } = await axiosInstance.put<Vehicle>(`/vehicles/${id}`, payload);
    return data;
  },

  async assign(id: string, body: { user_id: string | null; notes?: string }): Promise<Vehicle> {
    const { data } = await axiosInstance.put<Vehicle>(`/vehicles/${id}/assign`, body);
    return data;
  },

  async acknowledge(id: string, body?: { condition_notes?: string }): Promise<Vehicle> {
    const { data } = await axiosInstance.post<Vehicle>(`/vehicles/${id}/acknowledge`, body ?? {});
    return data;
  },

  async history(id: string): Promise<VehicleAssignment[]> {
    const { data } = await axiosInstance.get<VehicleAssignment[]>(`/vehicles/${id}/history`);
    return data;
  },

  async deactivate(id: string): Promise<Vehicle> {
    const { data } = await axiosInstance.delete<Vehicle>(`/vehicles/${id}`);
    return data;
  },

  async bulkImport(vehicles: BulkVehicleInput[]): Promise<BulkVehicleImportResult> {
    const { data } = await axiosInstance.post<BulkVehicleImportResult>('/vehicles/bulk-import', vehicles);
    return data;
  },
};
