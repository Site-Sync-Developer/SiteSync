import axiosInstance from './axiosInstance';
import type { Document } from '../models';

export type DocumentWithOwner = Document & { user_name?: string; user_email?: string };

export const documentService = {
  async getAll(): Promise<DocumentWithOwner[]> {
    const { data } = await axiosInstance.get<DocumentWithOwner[]>('/documents');
    return data;
  },

  async create(doc: Partial<Document>): Promise<Document> {
    const { data } = await axiosInstance.post<Document>('/documents', doc);
    return data;
  },

  async update(id: string, patch: { verified?: boolean; expiry_date?: string | null }): Promise<Document> {
    const { data } = await axiosInstance.put<Document>(`/documents/${id}`, patch);
    return data;
  },

  async remove(id: string): Promise<void> {
    await axiosInstance.delete(`/documents/${id}`);
  },
};
