import { createHash } from 'crypto';
import { maskFuelCard } from './card';

export interface ParsedFuelRow {
  line: number;
  externalRef: string;
  cardNumber: string;
  registration: string | null;
  transactionDate: Date;
  stationName: string | null;
  stationPostcode: string | null;
  fuelType: string | null;
  litres: number | null;
  netAmountPence: number;
  vatAmountPence: number | null;
  grossAmountPence: number;
  odometerMiles: number | null;
}

export interface FuelParseError {
  row: number;
  message: string;
}

export interface FuelVehicleRef {
  id: string;
  registration: string;
  fuelCardNumber: string | null;
}

export interface PlannedFuelRow extends ParsedFuelRow {
  vehicleId: string | null;
}

const FIELD_ALIASES: Record<string, string[]> = {
  externalRef: [
    'transaction id',
    'transaction reference',
    'trans id',
    'external ref',
    'auth code',
    'reference',
    'invoice',
    'receipt',
  ],
  card: ['card number', 'card no', 'fuel card', 'pan', 'card'],
  date: ['transaction date', 'purchase date', 'trans date', 'date'],
  time: ['transaction time', 'trans time', 'time'],
  station: ['site name', 'station name', 'merchant', 'outlet', 'station', 'site'],
  postcode: ['site postcode', 'station postcode', 'postal code', 'post code', 'postcode'],
  fuelType: ['product name', 'fuel type', 'product', 'grade', 'fuel'],
  litres: ['volume litres', 'quantity', 'litres', 'liters', 'volume', 'qty'],
  net: ['net amount', 'net value', 'nett', 'net'],
  vat: ['vat amount', 'vat value', 'vat', 'tax'],
  gross: ['gross amount', 'gross value', 'amount', 'total', 'gross'],
  registration: ['vehicle registration', 'vehicle reg', 'registration', 'vrn', 'vrm', 'reg'],
  odometer: ['odometer miles', 'odometer', 'mileage', 'miles'],
};

function headerKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/£/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function detectDelimiter(header: string): ',' | ';' | '\t' {
  const counts = {
    ',': header.split(',').length,
    ';': header.split(';').length,
    '\t': header.split('\t').length,
  };
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function parseCsvTable(text: string, delimiter: ',' | ';' | '\t'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

function mapHeaders(headers: string[]): Record<string, number> {
  const aliases = Object.entries(FIELD_ALIASES)
    .flatMap(([field, names]) => names.map((name) => ({ field, name })))
    .sort((a, b) => b.name.length - a.name.length);
  const columns: Record<string, number> = {};
  headers.forEach((header, index) => {
    const key = headerKey(header);
    const match = aliases.find((alias) => alias.name === key);
    if (match && columns[match.field] === undefined) columns[match.field] = index;
  });
  return columns;
}

function cell(row: string[], index: number | undefined): string {
  if (index == null) return '';
  return (row[index] ?? '').trim();
}

function moneyToPence(raw: string, alreadyPence: boolean): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/£/g, '').replace(/\s/g, '').replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return alreadyPence ? Math.round(value) : Math.round(value * 100);
}

function headerIsPence(headers: string[], index: number | undefined): boolean {
  if (index == null) return false;
  return headerKey(headers[index] ?? '').includes('pence');
}

function litresOf(raw: string): number | null {
  if (!raw) return null;
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(value) || value < 0 || value > 2000) return null;
  return Math.round(value * 1000) / 1000;
}

function odometerOf(raw: string): number | null {
  if (!raw) return null;
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isInteger(value) || value < 0 || value > 2_000_000) return null;
  return value;
}

function parseTransactionDate(dateRaw: string, timeRaw: string): Date | null {
  const date = dateRaw.trim();
  const time = timeRaw.trim();
  if (!time && /^\d{4}-\d{2}-\d{2}T/.test(date)) {
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  let dayMonth = date;
  let clock = time;
  if (!clock) {
    const split = /^(.+?)[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(date);
    if (split && !date.includes('T')) {
      dayMonth = split[1];
      clock = split[2];
    }
  }
  const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(dayMonth.trim());
  let isoDate = dayMonth.trim();
  if (parts) {
    const day = parts[1].padStart(2, '0');
    const month = parts[2].padStart(2, '0');
    let year = parts[3];
    if (year.length === 2) year = Number(year) > 70 ? `19${year}` : `20${year}`;
    isoDate = `${year}-${month}-${day}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  let isoTime = '00:00:00';
  if (clock) {
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clock);
    if (!match) return null;
    isoTime = `${match[1].padStart(2, '0')}:${match[2]}:${match[3] ?? '00'}`;
  }
  const parsed = new Date(`${isoDate}T${isoTime}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function syntheticRef(parts: Array<string | number | null>): string {
  const canonical = parts.map((part) => (part == null ? '' : String(part))).join('|');
  return `wex_${createHash('sha256').update(canonical).digest('hex').slice(0, 24)}`;
}

function clip(value: string, max: number): string | null {
  const text = value.trim();
  if (!text) return null;
  return text.slice(0, max);
}

export function parseWexEssoCsv(csv: string): { rows: ParsedFuelRow[]; errors: FuelParseError[] } {
  const source = csv.replace(/^\uFEFF/, '').trim();
  if (!source) return { rows: [], errors: [{ row: 1, message: 'CSV is empty' }] };
  const delimiter = detectDelimiter(source.split(/\r?\n/, 1)[0] ?? '');
  const table = parseCsvTable(source, delimiter);
  if (table.length < 2) return { rows: [], errors: [{ row: 1, message: 'CSV needs a header and at least one row' }] };
  const headers = table[0];
  const columns = mapHeaders(headers);
  if (columns.date == null || (columns.net == null && columns.gross == null)) {
    return {
      rows: [],
      errors: [{ row: 1, message: 'CSV needs a date column and a net or gross amount column' }],
    };
  }
  const rows: ParsedFuelRow[] = [];
  const errors: FuelParseError[] = [];
  table.slice(1).forEach((data, offset) => {
    const line = offset + 2;
    const card = cell(data, columns.card);
    const registration = clip(cell(data, columns.registration), 20);
    if (!card && !registration) {
      errors.push({ row: line, message: 'Card number or vehicle registration is required' });
      return;
    }
    const when = parseTransactionDate(cell(data, columns.date), cell(data, columns.time));
    if (!when) {
      errors.push({ row: line, message: 'Transaction date is invalid' });
      return;
    }
    const net = moneyToPence(cell(data, columns.net), headerIsPence(headers, columns.net));
    const vat = moneyToPence(cell(data, columns.vat), headerIsPence(headers, columns.vat));
    let gross = moneyToPence(cell(data, columns.gross), headerIsPence(headers, columns.gross));
    let resolvedNet = net;
    if (gross == null && resolvedNet != null) gross = resolvedNet + (vat ?? 0);
    if (resolvedNet == null && gross != null) resolvedNet = gross - (vat ?? 0);
    if (resolvedNet == null || gross == null) {
      errors.push({ row: line, message: 'A net or gross amount is required' });
      return;
    }
    const litres = litresOf(cell(data, columns.litres));
    const suppliedRef = clip(cell(data, columns.externalRef), 80);
    const externalRef = suppliedRef
      ? `wex:${suppliedRef}`.slice(0, 120)
      : syntheticRef([card, when.toISOString(), cell(data, columns.station), litres, gross, registration]);
    rows.push({
      line,
      externalRef,
      cardNumber: card ? maskFuelCard(card) : 'unspecified',
      registration: registration ? registration.toUpperCase() : null,
      transactionDate: when,
      stationName: clip(cell(data, columns.station), 120),
      stationPostcode: clip(cell(data, columns.postcode).toUpperCase(), 12),
      fuelType: clip(cell(data, columns.fuelType), 40),
      litres,
      netAmountPence: resolvedNet,
      vatAmountPence: vat,
      grossAmountPence: gross,
      odometerMiles: odometerOf(cell(data, columns.odometer)),
    });
  });
  return { rows, errors };
}

function digits(value: string): string {
  return value.replace(/\D/g, '');
}

export function matchFuelVehicle(row: Pick<ParsedFuelRow, 'registration' | 'cardNumber'>, vehicles: FuelVehicleRef[]): FuelVehicleRef | null {
  if (row.registration) {
    const compact = row.registration.replace(/\s/g, '').toUpperCase();
    const byRegistration = vehicles.find(
      (vehicle) => vehicle.registration.replace(/\s/g, '').toUpperCase() === compact
    );
    if (byRegistration) return byRegistration;
  }
  const card = row.cardNumber.trim();
  if (!card || card === 'unspecified') return null;
  const masked = maskFuelCard(card).toLowerCase();
  const byCard = vehicles.filter(
    (vehicle) => vehicle.fuelCardNumber && maskFuelCard(vehicle.fuelCardNumber).toLowerCase() === masked
  );
  if (byCard.length === 1) return byCard[0];
  if (byCard.length > 1) return null;
  const last4 = digits(card).slice(-4);
  if (last4.length < 4) return null;
  const byLast4 = vehicles.filter((vehicle) => {
    const stored = vehicle.fuelCardNumber ? digits(vehicle.fuelCardNumber) : '';
    return stored.slice(-4) === last4;
  });
  return byLast4.length === 1 ? byLast4[0] : null;
}

/**
 * imported: new rows matched to a vehicle
 * unmatched: new rows stored with no vehicle
 * skipped: duplicate external refs already in the file or the database
 */
export function planFuelCsvImport(input: {
  rows: ParsedFuelRow[];
  vehicles: FuelVehicleRef[];
  existingExternalRefs: Iterable<string>;
}): { inserts: PlannedFuelRow[]; imported: number; skipped: number; unmatched: number } {
  const existing = new Set(Array.from(input.existingExternalRefs).filter((ref) => ref));
  const seen = new Set<string>();
  const inserts: PlannedFuelRow[] = [];
  let imported = 0;
  let skipped = 0;
  let unmatched = 0;
  for (const row of input.rows) {
    if (existing.has(row.externalRef) || seen.has(row.externalRef)) {
      skipped += 1;
      continue;
    }
    seen.add(row.externalRef);
    const vehicle = matchFuelVehicle(row, input.vehicles);
    if (vehicle) {
      imported += 1;
      inserts.push({ ...row, cardNumber: maskFuelCard(row.cardNumber), vehicleId: vehicle.id });
    } else {
      unmatched += 1;
      inserts.push({ ...row, cardNumber: maskFuelCard(row.cardNumber), vehicleId: null });
    }
  }
  return { inserts, imported, skipped, unmatched };
}
