import axiosInstance from './axiosInstance';
import type { Variation, VariationStatus, VariationStatusPayload, VariationWritePayload } from '../models/variation';

export const variationsService = {
  async getAll(params?: { project_id?: string; status?: VariationStatus }): Promise<Variation[]> {
    const { data } = await axiosInstance.get<Variation[]>('/variations', { params });
    return data;
  },

  async getById(id: string): Promise<Variation> {
    const { data } = await axiosInstance.get<Variation>(`/variations/${id}`);
    return data;
  },

  async create(payload: VariationWritePayload): Promise<Variation> {
    const { data } = await axiosInstance.post<Variation>('/variations', payload);
    return data;
  },

  async updateStatus(id: string, payload: VariationStatusPayload): Promise<Variation> {
    const { data } = await axiosInstance.put<Variation>(`/variations/${id}/status`, payload);
    return data;
  },

  async remove(id: string): Promise<void> {
    await axiosInstance.delete(`/variations/${id}`);
  },
};
