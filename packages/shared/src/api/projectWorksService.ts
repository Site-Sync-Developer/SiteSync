import axiosInstance from './axiosInstance';
import type { ProjectWorkItem, ProjectWorkItemPatch, ProjectWorkItemWrite } from '../models/projectWorkItem';

export const projectWorksService = {
  async getAll(projectId: string): Promise<ProjectWorkItem[]> {
    const { data } = await axiosInstance.get<ProjectWorkItem[]>(`/projects/${projectId}/works`);
    return data;
  },

  async create(projectId: string, payload: ProjectWorkItemWrite): Promise<ProjectWorkItem> {
    const { data } = await axiosInstance.post<ProjectWorkItem>(`/projects/${projectId}/works`, payload);
    return data;
  },

  async update(projectId: string, itemId: string, payload: ProjectWorkItemPatch): Promise<ProjectWorkItem> {
    const { data } = await axiosInstance.put<ProjectWorkItem>(`/projects/${projectId}/works/${itemId}`, payload);
    return data;
  },

  async remove(projectId: string, itemId: string): Promise<void> {
    await axiosInstance.delete(`/projects/${projectId}/works/${itemId}`);
  },
};
