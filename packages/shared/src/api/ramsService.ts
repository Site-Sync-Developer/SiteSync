import axiosInstance from './axiosInstance';
import type { ProjectRams, RamsListResponse, RamsSignOff, RamsWritePayload } from '../models';

export const ramsService = {
  async list(projectId: string): Promise<RamsListResponse> {
    const { data } = await axiosInstance.get<RamsListResponse>('/rams', {
      params: { project_id: projectId },
    });
    return data;
  },

  async save(payload: RamsWritePayload): Promise<ProjectRams> {
    const { data } = await axiosInstance.post<ProjectRams>('/rams', payload);
    return data;
  },

  async sign(
    ramsId: string,
    payload: { signer_name: string; signature_data?: string | null }
  ): Promise<RamsSignOff> {
    const { data } = await axiosInstance.post<RamsSignOff>(`/rams/${ramsId}/sign`, payload);
    return data;
  },
};
