export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const TICKET_EXPIRING_WINDOW_DAYS = 30;

export type TicketStatus = 'valid' | 'expiring' | 'expired';

/** Calendar-ish day count. Negative once the expiry timestamp has passed. */
export function classifyTicket(
  expiresAt: Date,
  now = new Date()
): { status: TicketStatus; daysUntilExpiry: number } {
  const ms = expiresAt.getTime() - now.getTime();
  const daysUntilExpiry = ms >= 0 ? Math.ceil(ms / MS_PER_DAY) : Math.floor(ms / MS_PER_DAY);
  if (ms <= 0) return { status: 'expired', daysUntilExpiry };
  if (ms <= TICKET_EXPIRING_WINDOW_DAYS * MS_PER_DAY) return { status: 'expiring', daysUntilExpiry };
  return { status: 'valid', daysUntilExpiry };
}
