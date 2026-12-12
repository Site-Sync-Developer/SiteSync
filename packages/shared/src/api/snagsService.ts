import axios from 'axios';
import axiosInstance from './axiosInstance';
import type {
  Snag,
  SnagCreateInput,
  SnagListResponse,
  SnagPriority,
  SnagStatus,
  SnagSummary,
  SnagUpdateInput,
} from '../models/snag';

function unwrap<T>(request: Promise<T>): Promise<T> {
  return request.catch((err: unknown) => {
    if (axios.isAxiosError(err)) {
      const data = err.response?.data as { error?: string } | undefined;
      if (data?.error) throw new Error(data.error);
    }
    throw err;
  });
}

export type SnagListParams = {
  project_id?: string;
  status?: SnagStatus;
  priority?: SnagPriority;
  assigned_to_id?: string;
};

const EMPTY_SUMMARY: SnagSummary = { open: 0, inProgress: 0, fixed: 0, signedOff: 0, total: 0 };

export const snagsService = {
  async list(params?: SnagListParams): Promise<SnagListResponse> {
    const { data } = await unwrap(
      axiosInstance.get<SnagListResponse>('/snags', {
        params: {
          ...(params?.project_id ? { project_id: params.project_id } : {}),
          ...(params?.status ? { status: params.status } : {}),
          ...(params?.priority ? { priority: params.priority } : {}),
          ...(params?.assigned_to_id ? { assigned_to_id: params.assigned_to_id } : {}),
        },
      })
    );
    return {
      snags: data.snags ?? [],
      summary: data.summary ?? EMPTY_SUMMARY,
    };
  },

  async getById(id: string): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.get<Snag>(`/snags/${id}`));
    return data;
  },

  async create(input: SnagCreateInput): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.post<Snag>('/snags', input));
    return data;
  },

  async update(id: string, input: SnagUpdateInput): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.patch<Snag>(`/snags/${id}`, input));
    return data;
  },

  async fix(id: string, body?: { fix_notes?: string | null; after_photo_url?: string | null }): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.post<Snag>(`/snags/${id}/fix`, body ?? {}));
    return data;
  },

  async signOff(id: string, body?: { sign_off_notes?: string | null }): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.post<Snag>(`/snags/${id}/sign-off`, body ?? {}));
    return data;
  },

  async reopen(id: string, body?: { reason?: string | null }): Promise<Snag> {
    const { data } = await unwrap(axiosInstance.post<Snag>(`/snags/${id}/reopen`, body ?? {}));
    return data;
  },

  async remove(id: string): Promise<void> {
    await unwrap(axiosInstance.delete(`/snags/${id}`));
  },
};
