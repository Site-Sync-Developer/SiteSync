import express, { Router, type Request } from 'express';
import type { Server as IoServer } from 'socket.io';
import { Prisma, type FleetIntegrationProvider, type Vehicle } from '@prisma/client';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import { parseApiBaseUrl, publicMetadata, rejectSecretMetadata } from '../services/fleetIntegrations/metadata';
import { maskFuelCard } from '../services/fleetFuel/card';
import { parseWexEssoCsv, planFuelCsvImport } from '../services/fleetFuel/wexCsv';
import { compactRegistration, matchPingToVehicle } from '../services/fleetTracking/match';
import { fleetMovement } from '../services/fleetTracking/movement';
import { normaliseDriverPing } from '../services/fleetTracking/normalise';
import { describeProvider, providerEnv, pullProviderPositions, safeBaseUrl } from '../services/fleetTracking/providers';
import { getFleetTrackingAdapter } from '../services/fleetTracking';
import {
  FLEET_PROVIDERS,
  FUEL_PROVIDERS,
  isFleetProvider,
  isTrackingProvider,
  type FleetProviderName,
  type FuelProviderName,
  type LocationSourceName,
  type NormalisedLocationPing,
} from '../services/fleetTracking/types';
import { hashWebhookSecret, verifyFleetWebhook } from '../services/fleetTracking/webhookAuth';

const router = Router();

const personSelect = { id: true, firstName: true, lastName: true, email: true } as const;

type RawRequest = Request & { rawBody?: Buffer };

function isManager(req: AuthedRequest): boolean {
  return ['admin', 'supervisor', 'superadmin'].includes(effectiveRole(req));
}

function isAdmin(req: AuthedRequest): boolean {
  return ['admin', 'superadmin'].includes(effectiveRole(req));
}

function requireCompany(req: AuthedRequest, res: { status: (code: number) => { json: (body: unknown) => void } }): string | null {
  if (!req.companyId) {
    res.status(400).json({ error: 'Select a company' });
    return null;
  }
  return req.companyId;
}

function bodyOf(req: AuthedRequest): Record<string, unknown> {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? (req.body as Record<string, unknown>)
    : {};
}

function pick(body: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (body[key] !== undefined) return body[key];
  }
  return undefined;
}

function bearerToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || undefined;
}

function requestedCompanyId(req: Request, payload: unknown): string | null {
  const query = req.query.companyId ?? req.query.company_id;
  const header = req.header('x-company-id');
  const record = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : null;
  const raw = (Array.isArray(query) ? query[0] : query) ?? header ?? record?.companyId ?? record?.company_id;
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  return text ? text.slice(0, 64) : null;
}

function parseBound(value: unknown): Date | null | undefined {
  if (value == null || value === '') return undefined;
  if (Array.isArray(value)) return parseBound(value[0]);
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function integerPence(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, max);
}

function providerLabel(provider: string): string {
  return describeProvider(provider as FleetProviderName, {}, null).label;
}

function emitLocation(req: Request, vehicle: { companyId: string; id: string; registration: string }, ping: NormalisedLocationPing) {
  const io = req.app.get('io') as IoServer | undefined;
  io?.to(`company:${vehicle.companyId}`).emit('fleet:location_updated', {
    company_id: vehicle.companyId,
    vehicle_id: vehicle.id,
    registration: vehicle.registration,
    latitude: ping.latitude,
    longitude: ping.longitude,
    speed_mph: ping.speedMph,
    heading: ping.heading,
    ignition_on: ping.ignitionOn,
    address_label: ping.addressLabel,
    recorded_at: ping.recordedAt.toISOString(),
    source: ping.source,
  });
}

function trackerFromSource(source: LocationSourceName): 'quartix' | 'ram_tracking' | 'generic_webhook' | null {
  if (source === 'quartix' || source === 'ram_tracking') return source;
  if (source === 'webhook') return 'generic_webhook';
  return null;
}

async function recordPing(vehicle: Vehicle, ping: NormalisedLocationPing): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.vehicleLocationPing.create({
      data: {
        companyId: vehicle.companyId,
        vehicleId: vehicle.id,
        latitude: ping.latitude,
        longitude: ping.longitude,
        speedMph: ping.speedMph,
        heading: ping.heading,
        ignitionOn: ping.ignitionOn,
        addressLabel: ping.addressLabel,
        source: ping.source,
        recordedAt: ping.recordedAt,
      },
    });
    const fresh = await tx.vehicle.findUnique({
      where: { id: vehicle.id },
      select: { lastLocationAt: true, trackerDeviceId: true, trackerId: true, trackerProvider: true },
    });
    const data: Prisma.VehicleUpdateInput = {};
    const latest = !fresh?.lastLocationAt || ping.recordedAt.getTime() >= fresh.lastLocationAt.getTime();
    if (latest) {
      data.lastLatitude = ping.latitude;
      data.lastLongitude = ping.longitude;
      data.lastSpeedMph = ping.speedMph;
      data.lastHeading = ping.heading;
      data.lastLocationAt = ping.recordedAt;
      data.lastLocationLabel = ping.addressLabel;
      data.ignitionOn = ping.ignitionOn;
    }
    if (ping.deviceId && !fresh?.trackerDeviceId) {
      data.trackerDeviceId = ping.deviceId;
      if (!fresh?.trackerId) data.trackerId = ping.deviceId;
    }
    const nextProvider = trackerFromSource(ping.source);
    if (fresh?.trackerProvider === 'none' && nextProvider) data.trackerProvider = nextProvider;
    if (Object.keys(data).length) await tx.vehicle.update({ where: { id: vehicle.id }, data });
  });
}

async function applyPings(
  req: Request,
  pings: NormalisedLocationPing[],
  vehicles: Vehicle[],
  disabledCompanyIds: Set<string>
): Promise<{ accepted: number; unmatched: number; skipped: number }> {
  let accepted = 0;
  let unmatched = 0;
  let skipped = 0;
  for (const ping of pings) {
    const vehicle = matchPingToVehicle(ping, vehicles);
    if (!vehicle) {
      unmatched += 1;
      continue;
    }
    if (disabledCompanyIds.has(vehicle.companyId)) {
      skipped += 1;
      continue;
    }
    await recordPing(vehicle, ping);
    emitLocation(req, vehicle, ping);
    accepted += 1;
  }
  return { accepted, unmatched, skipped };
}

async function findVehiclesForPings(pings: NormalisedLocationPing[]): Promise<Vehicle[]> {
  const devices = [
    ...new Set(pings.map((ping) => ping.deviceId?.trim().toLowerCase()).filter((id): id is string => Boolean(id))),
  ];
  const registrations = [
    ...new Set(
      pings.map((ping) => (ping.registration ? compactRegistration(ping.registration) : '')).filter((id) => id)
    ),
  ];
  const parts: Prisma.Sql[] = [];
  if (devices.length) {
    parts.push(Prisma.sql`LOWER(COALESCE(tracker_device_id, '')) IN (${Prisma.join(devices)})`);
    parts.push(Prisma.sql`LOWER(COALESCE(tracker_id, '')) IN (${Prisma.join(devices)})`);
  }
  if (registrations.length) {
    parts.push(Prisma.sql`REPLACE(UPPER(registration), ' ', '') IN (${Prisma.join(registrations)})`);
  }
  if (!parts.length) return [];
  const ids = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM vehicles
    WHERE is_active = true AND (${Prisma.join(parts, ' OR ')})
  `;
  if (!ids.length) return [];
  return prisma.vehicle.findMany({ where: { id: { in: ids.map((row) => row.id) }, isActive: true } });
}

function csvText(body: unknown): string {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (typeof record.csv === 'string') return record.csv;
    if (typeof record.text === 'string') return record.text;
  }
  return '';
}

async function touchSync(
  companyId: string,
  provider: FleetIntegrationProvider,
  status: string,
  error: string | null
) {
  await prisma.fleetIntegrationConfig.updateMany({
    where: { companyId, provider },
    data: {
      lastSyncAt: new Date(),
      lastSyncStatus: status.slice(0, 40),
      lastSyncError: error ? error.slice(0, 500) : null,
    },
  });
}

function integrationJson(
  provider: FleetProviderName,
  row: {
    enabled: boolean;
    apiBaseUrl: string | null;
    lastSyncAt: Date | null;
    lastSyncStatus: string | null;
    lastSyncError: string | null;
    webhookSecretHash: string | null;
    metadataJson: unknown;
  } | null
) {
  const described = describeProvider(provider, process.env, row);
  const base = safeBaseUrl(row?.apiBaseUrl) ?? safeBaseUrl(providerEnv(provider).apiBaseUrl);
  return {
    provider,
    label: described.label,
    enabled: row?.enabled ?? false,
    credentials_configured: described.credentialsConfigured,
    status_label: described.statusLabel,
    message: described.message,
    api_base_url: base,
    last_sync_at: row?.lastSyncAt?.toISOString(),
    last_sync_status: row?.lastSyncStatus ?? undefined,
    last_sync_error: row?.lastSyncError ?? undefined,
    webhook_secret_set: Boolean(row?.webhookSecretHash),
    metadata: publicMetadata(row?.metadataJson),
  };
}

router.post('/tracking/webhook/:provider', async (req, res) => {
  const providerName = String(req.params.provider || '');
  if (!isTrackingProvider(providerName)) return res.status(404).json({ error: 'Unknown tracking provider' });

  const raw = (req as RawRequest).rawBody?.toString('utf8') ?? '';
  if (!raw.trim()) return res.status(400).json({ error: 'Expected a JSON body' });
  const payload: unknown = req.body;
  const normalised = getFleetTrackingAdapter(providerName).normaliseWebhook(payload);
  if (!normalised.pings.length) {
    return res.status(400).json({ error: 'No valid GPS pings', errors: normalised.errors });
  }

  const secrets = providerEnv(providerName, process.env);
  const signature = req.header('x-fleet-signature') || req.header('x-sitesync-signature');
  const shared = req.header('x-fleet-webhook-secret') || bearerToken(req.header('authorization'));
  const companyHint = requestedCompanyId(req, payload);

  if (companyHint) {
    const config = await prisma.fleetIntegrationConfig.findUnique({
      where: { companyId_provider: { companyId: companyHint, provider: providerName } },
    });
    if (config && !config.enabled) {
      return res.status(403).json({ error: `${providerLabel(providerName)} integration is disabled for this company.` });
    }
    const auth = verifyFleetWebhook({
      rawBody: raw,
      signatureHeader: signature,
      sharedSecret: shared,
      envSecret: secrets.webhookSecret,
      storedSecretHash: config?.webhookSecretHash,
    });
    if (!auth.ok) return res.status(auth.status).json({ error: auth.message });
    const vehicles = await prisma.vehicle.findMany({ where: { companyId: companyHint, isActive: true } });
    const result = await applyPings(req, normalised.pings, vehicles, new Set());
    return res.json({ ...result, errors: normalised.errors });
  }

  if (!secrets.webhookSecret) {
    return res.status(503).json({
      error:
        'Webhook secret is not configured yet. Pass companyId so the company webhook secret can be checked, or set the provider webhook secret.',
    });
  }
  const auth = verifyFleetWebhook({
    rawBody: raw,
    signatureHeader: signature,
    sharedSecret: shared,
    envSecret: secrets.webhookSecret,
  });
  if (!auth.ok) return res.status(auth.status).json({ error: auth.message });

  const vehicles = await findVehiclesForPings(normalised.pings);
  const companyIds = [...new Set(vehicles.map((vehicle) => vehicle.companyId))];
  const configs = companyIds.length
    ? await prisma.fleetIntegrationConfig.findMany({
        where: { provider: providerName, companyId: { in: companyIds } },
      })
    : [];
  const disabled = new Set(configs.filter((config) => !config.enabled).map((config) => config.companyId));
  const result = await applyPings(req, normalised.pings, vehicles, disabled);
  res.json({ ...result, errors: normalised.errors });
});

router.use(authMiddleware);

router.get('/tracking/live', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const vehicles = await prisma.vehicle.findMany({
    where: { companyId, isActive: true },
    include: { assignedUser: { select: personSelect } },
    orderBy: { registration: 'asc' },
  });
  const rank = { moving: 0, parked: 1, offline: 2 } as const;
  const mapped = vehicles
    .map((vehicle) => {
      const movement = fleetMovement({
        lastLocationAt: vehicle.lastLocationAt,
        lastSpeedMph: vehicle.lastSpeedMph,
        ignitionOn: vehicle.ignitionOn,
      });
      return {
        id: vehicle.id,
        registration: vehicle.registration,
        make: vehicle.make ?? undefined,
        model: vehicle.model ?? undefined,
        nickname: vehicle.nickname ?? undefined,
        tracker_provider: vehicle.trackerProvider,
        tracker_device_id: vehicle.trackerDeviceId ?? undefined,
        ignition_on: vehicle.ignitionOn ?? undefined,
        last_latitude: vehicle.lastLatitude ?? undefined,
        last_longitude: vehicle.lastLongitude ?? undefined,
        last_speed_mph: vehicle.lastSpeedMph ?? undefined,
        last_heading: vehicle.lastHeading ?? undefined,
        last_location_at: vehicle.lastLocationAt?.toISOString(),
        last_location_label: vehicle.lastLocationLabel ?? undefined,
        movement,
        online: movement !== 'offline',
        assigned_user: vehicle.assignedUser
          ? {
              id: vehicle.assignedUser.id,
              first_name: vehicle.assignedUser.firstName,
              last_name: vehicle.assignedUser.lastName,
              email: vehicle.assignedUser.email,
            }
          : null,
      };
    })
    .sort((a, b) => rank[a.movement] - rank[b.movement] || a.registration.localeCompare(b.registration));
  res.json({ as_of: new Date().toISOString(), vehicles: mapped });
});

router.post('/tracking/sync', async (req: AuthedRequest, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const requested = pick(bodyOf(req), 'provider');
  let providers: FleetProviderName[];
  if (requested == null || requested === '') {
    providers = ['quartix', 'ram_tracking', 'generic_webhook'];
  } else if (typeof requested === 'string' && isFleetProvider(requested)) {
    providers = [requested];
  } else {
    return res.status(400).json({ error: 'provider must be quartix, ram_tracking, generic_webhook, or wex_esso' });
  }

  const results = [];
  for (const provider of providers) {
    const row = await prisma.fleetIntegrationConfig.findUnique({
      where: { companyId_provider: { companyId, provider } },
    });
    const described = describeProvider(provider, process.env, row);
    if (described.syncStatus !== 'ready' || (provider !== 'quartix' && provider !== 'ram_tracking')) {
      await touchSync(companyId, provider, described.syncStatus, null);
      results.push({
        provider,
        status: described.syncStatus,
        message: described.message,
        accepted: 0,
      });
      continue;
    }
    const pulled = await pullProviderPositions(provider, process.env, row?.apiBaseUrl);
    if (!pulled.ok) {
      await touchSync(companyId, provider, 'error', pulled.message);
      results.push({ provider, status: 'error', message: pulled.message, accepted: 0 });
      continue;
    }
    const normalised = getFleetTrackingAdapter(provider).normaliseWebhook(pulled.payload);
    const vehicles = await prisma.vehicle.findMany({ where: { companyId, isActive: true } });
    const stored = await applyPings(req, normalised.pings, vehicles, new Set());
    const message = `Pulled ${normalised.pings.length} positions and stored ${stored.accepted}.`;
    await touchSync(companyId, provider, 'ok', stored.unmatched ? `${stored.unmatched} pings did not match a vehicle.` : null);
    results.push({ provider, status: 'ok', message, accepted: stored.accepted });
  }
  res.json({ ok: true, results });
});

router.get('/vehicles/:id/history', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const vehicle = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId } });
  if (!vehicle) return res.status(404).json({ error: 'Not found' });
  if (!isManager(req) && vehicle.assignedUserId !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  const from = parseBound(req.query.from);
  const to = parseBound(req.query.to);
  if (from === null || to === null) return res.status(400).json({ error: 'from and to must be dates' });
  const end = to ?? new Date();
  const start = from ?? new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const pings = await prisma.vehicleLocationPing.findMany({
    where: { companyId, vehicleId: vehicle.id, recordedAt: { gte: start, lte: end } },
    orderBy: { recordedAt: 'asc' },
    take: 2000,
  });
  res.json({
    vehicle_id: vehicle.id,
    from: start.toISOString(),
    to: end.toISOString(),
    pings: pings.map((ping) => ({
      id: ping.id,
      vehicle_id: ping.vehicleId,
      latitude: ping.latitude,
      longitude: ping.longitude,
      speed_mph: ping.speedMph ?? undefined,
      heading: ping.heading ?? undefined,
      ignition_on: ping.ignitionOn ?? undefined,
      address_label: ping.addressLabel ?? undefined,
      source: ping.source,
      recorded_at: ping.recordedAt.toISOString(),
    })),
  });
});

router.post('/vehicles/:id/ping', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const vehicle = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId, isActive: true } });
  if (!vehicle) return res.status(404).json({ error: 'Not found' });
  if (!isAdmin(req) && vehicle.assignedUserId !== req.userId) {
    return res.status(403).json({ error: 'Only the assigned driver or an admin can log a location' });
  }
  const normalised = normaliseDriverPing(bodyOf(req));
  if (!normalised.pings.length) {
    return res.status(400).json({ error: normalised.errors[0]?.message ?? 'latitude and longitude are required' });
  }
  const ping = normalised.pings[0];
  await recordPing(vehicle, ping);
  emitLocation(req, vehicle, ping);
  res.status(201).json({
    vehicle_id: vehicle.id,
    latitude: ping.latitude,
    longitude: ping.longitude,
    speed_mph: ping.speedMph ?? undefined,
    heading: ping.heading ?? undefined,
    ignition_on: ping.ignitionOn ?? undefined,
    address_label: ping.addressLabel ?? undefined,
    source: ping.source,
    recorded_at: ping.recordedAt.toISOString(),
  });
});

router.get('/fuel-transactions', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const vehicleId = String(pick(req.query as Record<string, unknown>, 'vehicle_id', 'vehicleId') ?? '').trim();
  const driverId = String(pick(req.query as Record<string, unknown>, 'driver_id', 'driverId') ?? '').trim();
  const from = parseBound(pick(req.query as Record<string, unknown>, 'from'));
  const to = parseBound(pick(req.query as Record<string, unknown>, 'to'));
  if (from === null || to === null) return res.status(400).json({ error: 'from and to must be dates' });

  const where: Prisma.FuelTransactionWhereInput = {
    companyId,
    ...(vehicleId ? { vehicleId } : {}),
    ...(driverId && isManager(req) ? { driverId } : {}),
    ...(from || to ? { transactionDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };
  if (!isManager(req)) {
    where.AND = [{ OR: [{ driverId: req.userId }, { vehicle: { assignedUserId: req.userId } }] }];
  }

  const [rows, totals] = await Promise.all([
    prisma.fuelTransaction.findMany({
      where,
      orderBy: { transactionDate: 'desc' },
      take: 200,
      include: {
        vehicle: { select: { registration: true } },
        driver: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.fuelTransaction.aggregate({
      where,
      _count: { _all: true },
      _sum: { litres: true, netAmountPence: true, vatAmountPence: true, grossAmountPence: true },
    }),
  ]);

  res.json({
    transactions: rows.map((row) => ({
      id: row.id,
      vehicle_id: row.vehicleId ?? undefined,
      registration: row.vehicle?.registration,
      driver_id: row.driverId ?? undefined,
      driver_name: row.driver ? `${row.driver.firstName} ${row.driver.lastName}`.trim() : undefined,
      card_number: maskFuelCard(row.cardNumber),
      provider: row.provider,
      transaction_date: row.transactionDate.toISOString(),
      station_name: row.stationName ?? undefined,
      station_postcode: row.stationPostcode ?? undefined,
      fuel_type: row.fuelType ?? undefined,
      litres: row.litres ?? undefined,
      net_amount_pence: row.netAmountPence,
      vat_amount_pence: row.vatAmountPence ?? undefined,
      gross_amount_pence: row.grossAmountPence,
      odometer_miles: row.odometerMiles ?? undefined,
      external_ref: row.externalRef ?? undefined,
      created_at: row.createdAt.toISOString(),
    })),
    totals: {
      count: totals._count._all,
      litres: totals._sum.litres ?? 0,
      net_amount_pence: totals._sum.netAmountPence ?? 0,
      vat_amount_pence: totals._sum.vatAmountPence ?? 0,
      gross_amount_pence: totals._sum.grossAmountPence ?? 0,
    },
  });
});

router.post(
  '/fuel-transactions/import-csv',
  express.text({ type: ['text/csv', 'text/plain', 'application/csv'], limit: '5mb' }),
  async (req: AuthedRequest, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
    const companyId = requireCompany(req, res);
    if (!companyId) return;
    const csv = csvText(req.body);
    if (!csv.trim()) return res.status(400).json({ error: 'Provide CSV text in the body or as { csv }' });
    const parsed = parseWexEssoCsv(csv);
    const vehicles = await prisma.vehicle.findMany({
      where: { companyId },
      select: { id: true, registration: true, fuelCardNumber: true },
    });
    const refs = parsed.rows.map((row) => row.externalRef);
    const existing = refs.length
      ? await prisma.fuelTransaction.findMany({
          where: { companyId, externalRef: { in: refs } },
          select: { externalRef: true },
        })
      : [];
    const plan = planFuelCsvImport({
      rows: parsed.rows,
      vehicles,
      existingExternalRefs: existing.flatMap((row) => (row.externalRef ? [row.externalRef] : [])),
    });
    if (plan.inserts.length) {
      try {
        await prisma.fuelTransaction.createMany({
          data: plan.inserts.map((row) => ({
            companyId,
            vehicleId: row.vehicleId,
            cardNumber: row.cardNumber,
            provider: 'wex_esso',
            transactionDate: row.transactionDate,
            stationName: row.stationName,
            stationPostcode: row.stationPostcode,
            fuelType: row.fuelType,
            litres: row.litres,
            netAmountPence: row.netAmountPence,
            vatAmountPence: row.vatAmountPence,
            grossAmountPence: row.grossAmountPence,
            odometerMiles: row.odometerMiles,
            externalRef: row.externalRef,
          })),
        });
      } catch (err) {
        if (typeof err === 'object' && err && 'code' in err && (err as { code: string }).code === 'P2002') {
          return res.status(409).json({ error: 'A transaction in this file was imported at the same time. Retry the import.' });
        }
        throw err;
      }
    }
    res.json({
      imported: plan.imported,
      skipped: plan.skipped + parsed.errors.length,
      unmatched: plan.unmatched,
      errors: parsed.errors,
    });
  }
);

router.post('/fuel-transactions', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const body = bodyOf(req);
  const card = optionalText(pick(body, 'card_number', 'cardNumber'), 64);
  if (!card) return res.status(400).json({ error: 'card_number is required' });
  const when = parseBound(pick(body, 'transaction_date', 'transactionDate'));
  if (!when) return res.status(400).json({ error: 'transaction_date is required' });
  const net = integerPence(pick(body, 'net_amount_pence', 'netAmountPence'));
  const gross = integerPence(pick(body, 'gross_amount_pence', 'grossAmountPence'));
  if (net == null || gross == null) {
    return res.status(400).json({ error: 'net_amount_pence and gross_amount_pence are required integers' });
  }
  if (Math.abs(net) > 100_000_000 || Math.abs(gross) > 100_000_000) {
    return res.status(400).json({ error: 'amount is too large' });
  }
  const vatRaw = pick(body, 'vat_amount_pence', 'vatAmountPence');
  const vat = vatRaw == null || vatRaw === '' ? null : integerPence(vatRaw);
  if (vatRaw != null && vatRaw !== '' && vat == null) return res.status(400).json({ error: 'vat_amount_pence must be an integer' });
  const litresRaw = pick(body, 'litres');
  const litres = litresRaw == null || litresRaw === '' ? null : Number(litresRaw);
  if (litres != null && (!Number.isFinite(litres) || litres < 0)) {
    return res.status(400).json({ error: 'litres must be a positive number' });
  }
  const odometerRaw = pick(body, 'odometer_miles', 'odometerMiles');
  const odometer = odometerRaw == null || odometerRaw === '' ? null : integerPence(odometerRaw);
  if (odometerRaw != null && odometerRaw !== '' && (odometer == null || odometer < 0)) {
    return res.status(400).json({ error: 'odometer_miles must be a whole number' });
  }

  let provider: FuelProviderName = 'manual';
  if (isManager(req)) {
    const requested = pick(body, 'provider');
    if (requested != null && requested !== '') {
      const text = String(requested).trim();
      if (!(FUEL_PROVIDERS as readonly string[]).includes(text)) {
        return res.status(400).json({ error: 'provider must be wex_esso, manual, or csv_import' });
      }
      provider = text as FuelProviderName;
    }
  }

  let vehicleId = optionalText(pick(body, 'vehicle_id', 'vehicleId'), 64) ?? null;
  let driverId = optionalText(pick(body, 'driver_id', 'driverId'), 64) ?? null;
  if (!isManager(req)) {
    driverId = req.userId ?? null;
    if (vehicleId) {
      const owned = await prisma.vehicle.findFirst({
        where: { id: vehicleId, companyId, assignedUserId: req.userId, isActive: true },
        select: { id: true },
      });
      if (!owned) return res.status(403).json({ error: 'That vehicle is not assigned to you' });
    }
  } else if (vehicleId) {
    const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, companyId }, select: { id: true } });
    if (!vehicle) return res.status(400).json({ error: 'Vehicle not found' });
  }

  try {
    const created = await prisma.fuelTransaction.create({
      data: {
        companyId,
        vehicleId,
        driverId,
        cardNumber: maskFuelCard(card),
        provider,
        transactionDate: when,
        stationName: optionalText(pick(body, 'station_name', 'stationName'), 120) ?? null,
        stationPostcode: optionalText(pick(body, 'station_postcode', 'stationPostcode'), 12) ?? null,
        fuelType: optionalText(pick(body, 'fuel_type', 'fuelType'), 40) ?? null,
        litres,
        netAmountPence: net,
        vatAmountPence: vat,
        grossAmountPence: gross,
        odometerMiles: odometer,
        externalRef: optionalText(pick(body, 'external_ref', 'externalRef'), 120) ?? null,
      },
      include: {
        vehicle: { select: { registration: true } },
        driver: { select: { firstName: true, lastName: true } },
      },
    });
    res.status(201).json({
      id: created.id,
      vehicle_id: created.vehicleId ?? undefined,
      registration: created.vehicle?.registration,
      driver_id: created.driverId ?? undefined,
      driver_name: created.driver ? `${created.driver.firstName} ${created.driver.lastName}`.trim() : undefined,
      card_number: created.cardNumber,
      provider: created.provider,
      transaction_date: created.transactionDate.toISOString(),
      station_name: created.stationName ?? undefined,
      station_postcode: created.stationPostcode ?? undefined,
      fuel_type: created.fuelType ?? undefined,
      litres: created.litres ?? undefined,
      net_amount_pence: created.netAmountPence,
      vat_amount_pence: created.vatAmountPence ?? undefined,
      gross_amount_pence: created.grossAmountPence,
      odometer_miles: created.odometerMiles ?? undefined,
      external_ref: created.externalRef ?? undefined,
      created_at: created.createdAt.toISOString(),
    });
  } catch (err) {
    if (typeof err === 'object' && err && 'code' in err && (err as { code: string }).code === 'P2002') {
      return res.status(409).json({ error: 'A transaction with this external ref already exists' });
    }
    throw err;
  }
});

router.get('/integrations', async (req: AuthedRequest, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const rows = await prisma.fleetIntegrationConfig.findMany({ where: { companyId } });
  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  res.json(FLEET_PROVIDERS.map((provider) => integrationJson(provider, byProvider.get(provider) ?? null)));
});

router.patch('/integrations/:provider', async (req: AuthedRequest, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const providerName = String(req.params.provider || '');
  if (!isFleetProvider(providerName)) return res.status(404).json({ error: 'Unknown provider' });
  const body = bodyOf(req);
  const enabledRaw = pick(body, 'enabled');
  if (enabledRaw !== undefined && typeof enabledRaw !== 'boolean') {
    return res.status(400).json({ error: 'enabled must be a boolean' });
  }
  const apiBase = parseApiBaseUrl(pick(body, 'api_base_url', 'apiBaseUrl'));
  if (apiBase === 'invalid') return res.status(400).json({ error: 'api_base_url must be an http(s) URL' });
  const secretRaw = pick(body, 'webhook_secret', 'webhookSecret');
  let webhookSecretHash: string | null | undefined;
  if (typeof secretRaw === 'string' && secretRaw.trim()) {
    if (secretRaw.trim().length < 16) {
      return res.status(400).json({ error: 'webhook secret must be at least 16 characters' });
    }
    webhookSecretHash = hashWebhookSecret(secretRaw.trim());
  }
  if (pick(body, 'clear_webhook_secret', 'clearWebhookSecret') === true) webhookSecretHash = null;
  const metadataRaw = pick(body, 'metadata');
  if (metadataRaw !== undefined) {
    const rejected = rejectSecretMetadata(metadataRaw);
    if (rejected) return res.status(400).json({ error: rejected });
  }
  if (
    enabledRaw === undefined &&
    apiBase === undefined &&
    webhookSecretHash === undefined &&
    metadataRaw === undefined
  ) {
    return res.status(400).json({ error: 'No changes' });
  }

  const metadataJson =
    metadataRaw === undefined ? undefined : metadataRaw === null ? Prisma.DbNull : (metadataRaw as Prisma.InputJsonValue);

  const saved = await prisma.fleetIntegrationConfig.upsert({
    where: { companyId_provider: { companyId, provider: providerName } },
    create: {
      companyId,
      provider: providerName,
      enabled: enabledRaw === true,
      apiBaseUrl: typeof apiBase === 'string' ? apiBase : null,
      webhookSecretHash: webhookSecretHash ?? null,
      ...(metadataJson !== undefined ? { metadataJson } : {}),
    },
    update: {
      ...(typeof enabledRaw === 'boolean' ? { enabled: enabledRaw } : {}),
      ...(apiBase !== undefined ? { apiBaseUrl: apiBase } : {}),
      ...(webhookSecretHash !== undefined ? { webhookSecretHash } : {}),
      ...(metadataJson !== undefined ? { metadataJson } : {}),
    },
  });
  res.json(integrationJson(providerName, saved));
});

export default router;
