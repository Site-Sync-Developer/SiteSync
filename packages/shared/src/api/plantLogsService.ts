import axiosInstance from './axiosInstance';
import type { PlantLog, PlantLogStatus, PlantOwnership } from '../models/plantLog';

export type PlantLogListParams = {
  project_id?: string;
  status?: PlantLogStatus;
  ownership?: PlantOwnership;
};

export type PlantLogWrite = {
  project_id?: string;
  name?: string;
  category?: string | null;
  ownership?: PlantOwnership;
  asset_tag_or_serial?: string | null;
  quantity?: number;
  supplier_name?: string | null;
  hire_reference?: string | null;
  daily_rate?: number | null;
  on_site_at?: string;
  expected_off_hire_at?: string | null;
  responsible_user_id?: string | null;
  hire_responsible_user_id?: string | null;
  notes?: string | null;
  status?: PlantLogStatus;
  off_hire_reference?: string | null;
  note?: string;
};

export const plantLogsService = {
  async list(params?: PlantLogListParams): Promise<PlantLog[]> {
    const { data } = await axiosInstance.get<PlantLog[]>('/plant-logs', { params });
    return data;
  },

  async create(plant: PlantLogWrite): Promise<PlantLog> {
    const { data } = await axiosInstance.post<PlantLog>('/plant-logs', plant);
    return data;
  },

  async update(id: string, plant: PlantLogWrite): Promise<PlantLog> {
    const { data } = await axiosInstance.put<PlantLog>(`/plant-logs/${id}`, plant);
    return data;
  },

  async requestOffHire(id: string, note?: string): Promise<PlantLog> {
    const { data } = await axiosInstance.post<PlantLog>(`/plant-logs/${id}/request-off-hire`, {
      note: note?.trim() || undefined,
    });
    return data;
  },

  async confirmOffHire(id: string, offHireReference?: string): Promise<PlantLog> {
    const { data } = await axiosInstance.post<PlantLog>(`/plant-logs/${id}/confirm-off-hire`, {
      off_hire_reference: offHireReference?.trim() || undefined,
    });
    return data;
  },

  async remove(id: string): Promise<void> {
    await axiosInstance.delete(`/plant-logs/${id}`);
  },
};
