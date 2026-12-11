export const TICKET_TYPES = [
  'CSCS',
  'CPCS',
  'Driving Licence',
  'Asbestos Awareness',
  'First Aid',
  'PASMA',
  'IPAF',
  'SSSTS',
  'SMSTS',
  'Other',
] as const;

export type TicketTypeName = (typeof TICKET_TYPES)[number];

export type TicketStatus = 'valid' | 'expiring' | 'expired';

export interface StaffTicket {
  id: string;
  company_id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  ticket_type: string;
  card_number?: string | null;
  issuer?: string | null;
  issued_at?: string | null;
  expires_at: string;
  photo_url?: string | null;
  notes?: string | null;
  alert_30d_sent_at?: string | null;
  alert_7d_sent_at?: string | null;
  alert_expired_sent_at?: string | null;
  created_at: string;
  updated_at: string;
  daysUntilExpiry: number;
  status: TicketStatus;
}

export interface StaffTicketWritePayload {
  user_id?: string;
  ticket_type: string;
  card_number?: string | null;
  issuer?: string | null;
  issued_at?: string | null;
  expires_at: string;
  photo_url?: string | null;
  notes?: string | null;
}

export function ticketStatusColor(status: TicketStatus): string {
  if (status === 'expired') return '#c62828';
  if (status === 'expiring') return '#ef6c00';
  return '#2e7d32';
}

export function ticketStatusLabel(ticket: Pick<StaffTicket, 'status' | 'daysUntilExpiry'>): string {
  if (ticket.status === 'expired') return 'Expired';
  if (ticket.status === 'expiring') {
    return ticket.daysUntilExpiry <= 1 ? 'Expires today' : `${ticket.daysUntilExpiry}d left`;
  }
  return `${ticket.daysUntilExpiry}d left`;
}
