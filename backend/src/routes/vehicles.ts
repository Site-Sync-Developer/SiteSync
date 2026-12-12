import { Router } from 'express';
import type { Server as IoServer } from 'socket.io';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, effectiveRole } from '../middleware/auth';
import { createNotification } from '../lib/createNotification';
import { dispatchVehiclePortalWebhook } from '../lib/portalWebhook';
import * as S from '../lib/serialize';
import { maskFuelCard } from '../services/fleetFuel/card';
import { parseTrackerProvider } from '../services/fleetTracking/types';
import { validateBulkVehicleImport } from '../services/fleetVehicles/bulkImport';

const router = Router();
router.use(authMiddleware);

const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
} as const;

const vehicleInclude = {
  assignedUser: { select: personSelect },
  assignmentHistory: {
    where: { unassignedAt: null },
    orderBy: { assignedAt: 'desc' as const },
    take: 1,
    select: { acknowledgedAt: true, conditionNotes: true },
  },
} satisfies Prisma.VehicleInclude;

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
  return (req.body ?? {}) as Record<string, unknown>;
}

function pick(body: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (body[key] !== undefined) return body[key];
  }
  return undefined;
}

function normalizeRegistration(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, max);
}

function storeFuelCard(value: unknown): string | null | undefined {
  const text = optionalText(value, 64);
  if (text == null) return text;
  return maskFuelCard(text);
}

function isUniqueConflict(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002';
}

function publishVehicle(req: AuthedRequest, vehicle: ReturnType<typeof S.vehicle>) {
  const companyId = req.companyId;
  if (!companyId) return;
  const io = req.app.get('io') as IoServer | undefined;
  // Company room includes every signed-in member. Omit fuel-card and tracker
  // values from the broadcast; clients refetch the records they are allowed to see.
  const {
    fuel_card_number: _fuelCard,
    tracker_id: _tracker,
    tracker_device_id: _trackerDevice,
    ...broadcast
  } = vehicle;
  io?.to(`company:${companyId}`).emit('vehicle:updated', {
    event: 'vehicle.updated',
    companyId,
    data: broadcast,
  });
  dispatchVehiclePortalWebhook(companyId, vehicle);
}

async function loadVehicle(id: string, companyId: string) {
  return prisma.vehicle.findFirst({
    where: { id, companyId },
    include: vehicleInclude,
  });
}

async function assertCompanyUser(companyId: string, userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true, deletedAt: null },
    select: { id: true, companyId: true, firstName: true, lastName: true },
  });
  if (!user) return null;
  if (user.companyId === companyId) return user;
  const membership = await prisma.companyMembership.findUnique({
    where: { userId_companyId: { userId, companyId } },
    select: { userId: true },
  });
  return membership ? user : null;
}

async function notifyAssignedDriver(
  req: AuthedRequest,
  userId: string,
  registration: string,
  nickname: string | null
) {
  const label = nickname ? `${registration} (${nickname})` : registration;
  const io = req.app.get('io') as IoServer | undefined;
  try {
    await createNotification(prisma, io, {
      userId,
      title: 'Vehicle assigned to you',
      body: `You are the responsible driver for ${label}. Open the app and acknowledge responsibility for this vehicle.`,
      type: 'info',
    });
  } catch (err) {
    console.error('Vehicle assignment notification failed:', err instanceof Error ? err.message : err);
  }
}

router.get('/', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const userIdFilter = String(pick(req.query as Record<string, unknown>, 'user_id', 'userId') ?? '').trim();
  const manager = isManager(req);

  if (!manager && userIdFilter && userIdFilter !== req.userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const vehicles = await prisma.vehicle.findMany({
    where: {
      companyId,
      isActive: true,
      ...(manager
        ? userIdFilter
          ? { assignedUserId: userIdFilter }
          : {}
        : { assignedUserId: req.userId }),
    },
    include: vehicleInclude,
    orderBy: { registration: 'asc' },
  });

  res.json(vehicles.map(S.vehicle));
});

router.post('/', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const body = bodyOf(req);
  const registration = normalizeRegistration(pick(body, 'registration'));
  if (!registration) return res.status(400).json({ error: 'registration is required' });
  if (registration.length > 20) return res.status(400).json({ error: 'registration is too long' });

  const assignedRaw = pick(body, 'assigned_user_id', 'assignedUserId');
  const assignedUserId =
    assignedRaw === null || assignedRaw === '' || assignedRaw === undefined
      ? null
      : String(assignedRaw).trim();

  if (assignedUserId) {
    const assignee = await assertCompanyUser(companyId, assignedUserId);
    if (!assignee) return res.status(400).json({ error: 'Assigned user is not an active member of this company' });
  }

  const trackerProvider = parseTrackerProvider(pick(body, 'tracker_provider', 'trackerProvider'));
  if (!trackerProvider.ok) return res.status(400).json({ error: 'tracker_provider is invalid' });

  const now = new Date();
  try {
    const created = await prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.create({
        data: {
          companyId,
          registration,
          make: optionalText(pick(body, 'make'), 80) ?? null,
          model: optionalText(pick(body, 'model'), 80) ?? null,
          nickname: optionalText(pick(body, 'nickname'), 80) ?? null,
          fuelCardNumber: storeFuelCard(pick(body, 'fuel_card_number', 'fuelCardNumber')) ?? null,
          fuelCardProvider:
            optionalText(pick(body, 'fuel_card_provider', 'fuelCardProvider'), 40)?.toLowerCase() ?? null,
          trackerId: optionalText(pick(body, 'tracker_id', 'trackerId'), 64) ?? null,
          trackerDeviceId: optionalText(pick(body, 'tracker_device_id', 'trackerDeviceId'), 64) ?? null,
          ...(trackerProvider.value !== undefined ? { trackerProvider: trackerProvider.value } : {}),
          notes: optionalText(pick(body, 'notes'), 2000) ?? null,
          assignedUserId,
          assignedAt: assignedUserId ? now : null,
        },
      });
      if (assignedUserId) {
        await tx.vehicleAssignmentHistory.create({
          data: {
            companyId,
            vehicleId: vehicle.id,
            userId: assignedUserId,
            assignedByUserId: req.userId,
            assignedAt: now,
            notes: optionalText(pick(body, 'assignment_notes', 'assignmentNotes'), 2000) ?? null,
          },
        });
      }
      return tx.vehicle.findUniqueOrThrow({ where: { id: vehicle.id }, include: vehicleInclude });
    });

    const payload = S.vehicle(created);
    publishVehicle(req, payload);
    if (assignedUserId) {
      await notifyAssignedDriver(req, assignedUserId, created.registration, created.nickname);
    }
    res.status(201).json(payload);
  } catch (err) {
    if (isUniqueConflict(err)) {
      return res.status(409).json({ error: 'A vehicle with this registration already exists' });
    }
    throw err;
  }
});

router.put('/:id', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const existing = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId, isActive: true } });
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const body = bodyOf(req);
  const data: Prisma.VehicleUpdateInput = {};

  if (pick(body, 'registration') !== undefined) {
    const registration = normalizeRegistration(pick(body, 'registration'));
    if (!registration) return res.status(400).json({ error: 'registration is required' });
    if (registration.length > 20) return res.status(400).json({ error: 'registration is too long' });
    data.registration = registration;
  }

  const make = optionalText(pick(body, 'make'), 80);
  if (make !== undefined) data.make = make;
  const model = optionalText(pick(body, 'model'), 80);
  if (model !== undefined) data.model = model;
  const nickname = optionalText(pick(body, 'nickname'), 80);
  if (nickname !== undefined) data.nickname = nickname;
  const fuelCardNumber = storeFuelCard(pick(body, 'fuel_card_number', 'fuelCardNumber'));
  if (fuelCardNumber !== undefined) data.fuelCardNumber = fuelCardNumber;
  const fuelCardProvider = optionalText(pick(body, 'fuel_card_provider', 'fuelCardProvider'), 40);
  if (fuelCardProvider !== undefined) data.fuelCardProvider = fuelCardProvider?.toLowerCase() ?? null;
  const trackerId = optionalText(pick(body, 'tracker_id', 'trackerId'), 64);
  if (trackerId !== undefined) data.trackerId = trackerId;
  const trackerDeviceId = optionalText(pick(body, 'tracker_device_id', 'trackerDeviceId'), 64);
  if (trackerDeviceId !== undefined) data.trackerDeviceId = trackerDeviceId;
  if (pick(body, 'tracker_provider', 'trackerProvider') !== undefined) {
    const parsed = parseTrackerProvider(pick(body, 'tracker_provider', 'trackerProvider'));
    if (!parsed.ok || parsed.value === undefined) return res.status(400).json({ error: 'tracker_provider is invalid' });
    data.trackerProvider = parsed.value;
  }
  const notes = optionalText(pick(body, 'notes'), 2000);
  if (notes !== undefined) data.notes = notes;

  try {
    await prisma.vehicle.update({ where: { id: existing.id }, data });
  } catch (err) {
    if (isUniqueConflict(err)) {
      return res.status(409).json({ error: 'A vehicle with this registration already exists' });
    }
    throw err;
  }

  const updated = await loadVehicle(existing.id, companyId);
  if (!updated) return res.status(404).json({ error: 'Not found' });
  const payload = S.vehicle(updated);
  publishVehicle(req, payload);
  res.json(payload);
});

router.put('/:id/assign', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const existing = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId, isActive: true } });
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const body = bodyOf(req);
  if (pick(body, 'user_id', 'userId') === undefined) {
    return res.status(400).json({ error: 'user_id is required (use null to unassign)' });
  }
  const rawUser = pick(body, 'user_id', 'userId');
  const nextUserId = rawUser === null || rawUser === '' ? null : String(rawUser).trim();
  const notes = optionalText(pick(body, 'notes'), 2000);

  if (nextUserId) {
    const assignee = await assertCompanyUser(companyId, nextUserId);
    if (!assignee) return res.status(400).json({ error: 'Assigned user is not an active member of this company' });
  }

  const previousUserId = existing.assignedUserId;
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const sameDriver = nextUserId !== null && nextUserId === previousUserId;
    if (sameDriver) {
      if (notes !== undefined) {
        await tx.vehicleAssignmentHistory.updateMany({
          where: { vehicleId: existing.id, unassignedAt: null, userId: nextUserId },
          data: { notes },
        });
      }
      return tx.vehicle.findUniqueOrThrow({ where: { id: existing.id }, include: vehicleInclude });
    }

    await tx.vehicleAssignmentHistory.updateMany({
      where: { vehicleId: existing.id, unassignedAt: null },
      data: { unassignedAt: now },
    });
    await tx.vehicle.update({
      where: { id: existing.id },
      data: {
        assignedUserId: nextUserId,
        assignedAt: nextUserId ? now : null,
      },
    });
    if (nextUserId) {
      await tx.vehicleAssignmentHistory.create({
        data: {
          companyId,
          vehicleId: existing.id,
          userId: nextUserId,
          assignedByUserId: req.userId,
          assignedAt: now,
          notes: notes ?? null,
        },
      });
    }
    return tx.vehicle.findUniqueOrThrow({ where: { id: existing.id }, include: vehicleInclude });
  });

  const payload = S.vehicle(updated);
  publishVehicle(req, payload);
  if (nextUserId && nextUserId !== previousUserId) {
    await notifyAssignedDriver(req, nextUserId, updated.registration, updated.nickname);
  }
  res.json(payload);
});

router.post('/:id/acknowledge', async (req: AuthedRequest, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const existing = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId, isActive: true } });
  if (!existing) return res.status(404).json({ error: 'Not found' });
  if (!existing.assignedUserId || existing.assignedUserId !== req.userId) {
    return res.status(403).json({ error: 'Only the responsible driver can acknowledge this vehicle' });
  }

  const body = bodyOf(req);
  const conditionNotes = optionalText(pick(body, 'condition_notes', 'conditionNotes'), 2000);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const open = await tx.vehicleAssignmentHistory.findFirst({
      where: { vehicleId: existing.id, userId: req.userId, unassignedAt: null },
      orderBy: { assignedAt: 'desc' },
    });
    if (!open) {
      return null;
    }
    await tx.vehicleAssignmentHistory.update({
      where: { id: open.id },
      data: {
        acknowledgedAt: open.acknowledgedAt ?? now,
        ...(conditionNotes !== undefined ? { conditionNotes } : {}),
      },
    });
    return tx.vehicle.findUniqueOrThrow({ where: { id: existing.id }, include: vehicleInclude });
  });

  if (!updated) {
    return res.status(409).json({ error: 'No open assignment to acknowledge' });
  }

  const payload = S.vehicle(updated);
  publishVehicle(req, payload);
  res.json(payload);
});

router.get('/:id/history', async (req: AuthedRequest, res) => {
  if (!isManager(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true },
  });
  if (!vehicle) return res.status(404).json({ error: 'Not found' });

  const rows = await prisma.vehicleAssignmentHistory.findMany({
    where: { vehicleId: vehicle.id, companyId },
    orderBy: { assignedAt: 'asc' },
    include: {
      user: { select: personSelect },
      assignedBy: { select: personSelect },
    },
  });

  res.json(rows.map(S.vehicleAssignment));
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const existing = await prisma.vehicle.findFirst({ where: { id: req.params.id, companyId } });
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    await tx.vehicleAssignmentHistory.updateMany({
      where: { vehicleId: existing.id, unassignedAt: null },
      data: { unassignedAt: now },
    });
    return tx.vehicle.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        assignedUserId: null,
        assignedAt: null,
      },
      include: vehicleInclude,
    });
  });

  const payload = S.vehicle(updated);
  publishVehicle(req, payload);
  res.json(payload);
});

router.post('/bulk-import', async (req: AuthedRequest, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Forbidden' });
  const companyId = requireCompany(req, res);
  if (!companyId) return;
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
  if (!company) return res.status(400).json({ error: 'Select a company' });

  const validated = validateBulkVehicleImport(req.body, { expectedCompanyName: company.name });
  if (!validated.vehicles.length) {
    return res.status(400).json({
      error: validated.errors[0]?.message ?? 'No valid vehicles to import',
      created: 0,
      updated: 0,
      assigned: 0,
      errors: validated.errors,
      unmatched_drivers: [],
    });
  }

  const emails = [
    ...new Set(validated.vehicles.flatMap((row) => (row.assignedDriverEmail ? [row.assignedDriverEmail] : []))),
  ];
  const drivers = new Map<string, { id: string }>();
  if (emails.length) {
    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: emails.map((email) => ({ email: { equals: email, mode: 'insensitive' as const } })),
      },
      select: {
        id: true,
        email: true,
        companyId: true,
        memberships: { where: { companyId }, select: { companyId: true } },
      },
    });
    for (const user of users) {
      if (user.companyId === companyId || user.memberships.length > 0) {
        drivers.set(user.email.toLowerCase(), { id: user.id });
      }
    }
  }

  const existing = await prisma.vehicle.findMany({ where: { companyId } });
  let created = 0;
  let updated = 0;
  let assigned = 0;
  const unmatchedDrivers: string[] = [];
  const errors = [...validated.errors];

  for (const row of validated.vehicles) {
    const driver = row.assignedDriverEmail ? drivers.get(row.assignedDriverEmail) : undefined;
    if (row.assignedDriverEmail && !driver) unmatchedDrivers.push(row.assignedDriverEmail);
    const compact = row.registration.replace(/\s+/g, '');
    const current = existing.find((vehicle) => vehicle.registration.replace(/\s+/g, '').toUpperCase() === compact);
    const now = new Date();
    try {
      if (!current) {
        const vehicle = await prisma.$transaction(async (tx) => {
          const createdVehicle = await tx.vehicle.create({
            data: {
              companyId,
              registration: row.registration,
              make: row.make ?? null,
              model: row.model ?? null,
              fuelCardNumber: row.fuelCardNumber ?? null,
              fuelCardProvider: row.fuelCardNumber ? 'wex_esso' : null,
              trackerProvider: row.trackerProvider ?? 'none',
              trackerDeviceId: row.trackerDeviceId ?? null,
              trackerId: row.trackerDeviceId ?? null,
              assignedUserId: driver?.id ?? null,
              assignedAt: driver ? now : null,
            },
          });
          if (driver) {
            await tx.vehicleAssignmentHistory.create({
              data: {
                companyId,
                vehicleId: createdVehicle.id,
                userId: driver.id,
                assignedByUserId: req.userId,
                assignedAt: now,
              },
            });
          }
          return createdVehicle;
        });
        existing.push(vehicle);
        created += 1;
        if (driver) {
          assigned += 1;
          await notifyAssignedDriver(req, driver.id, vehicle.registration, vehicle.nickname);
        }
      } else {
        const data: Prisma.VehicleUncheckedUpdateInput = { isActive: true };
        if (row.make !== undefined) data.make = row.make;
        if (row.model !== undefined) data.model = row.model;
        if (row.fuelCardNumber !== undefined) {
          data.fuelCardNumber = row.fuelCardNumber;
          data.fuelCardProvider = row.fuelCardNumber ? 'wex_esso' : null;
        }
        if (row.trackerProvider !== undefined) data.trackerProvider = row.trackerProvider;
        if (row.trackerDeviceId !== undefined) {
          data.trackerDeviceId = row.trackerDeviceId;
          if (row.trackerDeviceId && !current.trackerId) data.trackerId = row.trackerDeviceId;
        }
        const nextDriverId = driver?.id;
        const driverChanged = Boolean(nextDriverId) && nextDriverId !== current.assignedUserId;
        if (driverChanged && nextDriverId) {
          data.assignedUserId = nextDriverId;
          data.assignedAt = now;
        }
        await prisma.$transaction(async (tx) => {
          if (driverChanged && nextDriverId) {
            await tx.vehicleAssignmentHistory.updateMany({
              where: { vehicleId: current.id, unassignedAt: null },
              data: { unassignedAt: now },
            });
            await tx.vehicleAssignmentHistory.create({
              data: {
                companyId,
                vehicleId: current.id,
                userId: nextDriverId,
                assignedByUserId: req.userId,
                assignedAt: now,
              },
            });
          }
          await tx.vehicle.update({ where: { id: current.id }, data });
        });
        current.isActive = true;
        if (driverChanged && nextDriverId) {
          current.assignedUserId = nextDriverId;
          assigned += 1;
          await notifyAssignedDriver(req, nextDriverId, current.registration, current.nickname);
        }
        updated += 1;
      }
      const savedId = current?.id ?? existing[existing.length - 1]?.id;
      if (savedId) {
        const full = await loadVehicle(savedId, companyId);
        if (full) publishVehicle(req, S.vehicle(full));
      }
    } catch (err) {
      if (isUniqueConflict(err)) {
        errors.push({ index: row.index, message: `Could not save ${row.registration}` });
        continue;
      }
      throw err;
    }
  }

  res.json({
    created,
    updated,
    assigned,
    errors,
    unmatched_drivers: [...new Set(unmatchedDrivers)],
  });
});

export default router;
