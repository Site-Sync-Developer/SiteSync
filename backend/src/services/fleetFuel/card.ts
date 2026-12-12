/**
 * Store a card reference, never a full PAN.
 * Values that are already masked, and short non-numeric refs, are kept.
 * A 12–19 digit card number is reduced to the last four digits.
 */
export function maskFuelCard(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (/[*•]/.test(trimmed)) return trimmed.slice(0, 64);
  const compact = trimmed.replace(/[\s-]/g, '');
  if (/^\d{12,19}$/.test(compact)) return `****${compact.slice(-4)}`;
  return trimmed.slice(0, 64);
}
