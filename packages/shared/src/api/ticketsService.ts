import axiosInstance from './axiosInstance';
import type { StaffTicket, StaffTicketWritePayload, TicketStatus } from '../models';

export const ticketsService = {
  async list(params?: { user_id?: string; status?: TicketStatus }): Promise<StaffTicket[]> {
    const { data } = await axiosInstance.get<StaffTicket[]>('/tickets', { params });
    return data;
  },

  async create(payload: StaffTicketWritePayload): Promise<StaffTicket> {
    const { data } = await axiosInstance.post<StaffTicket>('/tickets', payload);
    return data;
  },

  async update(id: string, payload: Partial<StaffTicketWritePayload>): Promise<StaffTicket> {
    const { data } = await axiosInstance.put<StaffTicket>(`/tickets/${id}`, payload);
    return data;
  },

  async remove(id: string): Promise<void> {
    await axiosInstance.delete(`/tickets/${id}`);
  },

  async checkExpiry(): Promise<{ ok: boolean; checked: number; alerts: number }> {
    const { data } = await axiosInstance.post<{ ok: boolean; checked: number; alerts: number }>(
      '/tickets/check-expiry'
    );
    return data;
  },
};
