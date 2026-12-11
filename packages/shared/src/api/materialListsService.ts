import axios from 'axios';
import axiosInstance from './axiosInstance';
import type { MaterialList, MaterialListCreateInput, MaterialListStatus } from '../models';

function unwrap<T>(request: Promise<T>): Promise<T> {
  return request.catch((err: unknown) => {
    if (axios.isAxiosError(err)) {
      const data = err.response?.data as { error?: string } | undefined;
      if (data?.error) throw new Error(data.error);
    }
    throw err;
  });
}

export const materialListsService = {
  async list(filters?: { project_id?: string; status?: MaterialListStatus }): Promise<MaterialList[]> {
    const { data } = await unwrap(
      axiosInstance.get<MaterialList[]>('/material-lists', {
        params: {
          ...(filters?.project_id ? { project_id: filters.project_id } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
      })
    );
    return data;
  },

  async create(input: MaterialListCreateInput): Promise<MaterialList> {
    const { data } = await unwrap(axiosInstance.post<MaterialList>('/material-lists', input));
    return data;
  },

  async updateStatus(
    id: string,
    body: { status: MaterialListStatus; manager_notes?: string | null }
  ): Promise<MaterialList> {
    const { data } = await unwrap(axiosInstance.put<MaterialList>(`/material-lists/${id}/status`, body));
    return data;
  },

  async remove(id: string): Promise<void> {
    await unwrap(axiosInstance.delete(`/material-lists/${id}`));
  },
};
