import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { matchPingToVehicle } from './match';
import { fleetMovement } from './movement';
import { normaliseDriverPing, normaliseTrackingPayload } from './normalise';
import { describeProvider } from './providers';
import { getFleetTrackingAdapter } from './index';
import { fleetSignature, hashWebhookSecret, verifyFleetWebhook } from './webhookAuth';

const NOW = new Date('2026-12-12T12:00:00.000Z');

describe('GPS webhook normalisers', () => {
  it('normalises a Quartix vehicle, including kilometres per hour', () => {
    const result = normaliseTrackingPayload(
      'quartix',
      {
        VehicleID: 'Q-100',
        RegistrationNumber: 'ab12 cde',
        Latitude: '51.5074',
        Longitude: '-0.1278',
        SpeedKph: 100,
        Heading: 90,
        IgnitionOn: 'true',
        Address: 'A13 East India Dock Road',
        LastEventDateTime: '2026-12-12T10:00:00Z',
      },
      NOW
    );
    assert.equal(result.errors.length, 0);
    assert.equal(result.pings.length, 1);
    const ping = result.pings[0];
    assert.equal(ping.source, 'quartix');
    assert.equal(ping.deviceId, 'Q-100');
    assert.equal(ping.registration, 'ab12 cde');
    assert.equal(ping.latitude, 51.5074);
    assert.equal(ping.longitude, -0.1278);
    assert.equal(ping.speedMph, 62.1);
    assert.equal(ping.heading, 90);
    assert.equal(ping.ignitionOn, true);
    assert.equal(ping.addressLabel, 'A13 East India Dock Road');
    assert.equal(ping.recordedAt.toISOString(), '2026-12-12T10:00:00.000Z');
  });

  it('reads a Quartix list and drops a fix that is off the map', () => {
    const result = getFleetTrackingAdapter('quartix').normaliseWebhook(
      {
        Vehicles: [
          { VehicleID: 'Q-1', Latitude: 51.5, Longitude: -0.1, Speed: 28 },
          { VehicleID: 'Q-2', Latitude: 120, Longitude: 0 },
        ],
      },
      NOW
    );
    assert.equal(result.pings.length, 1);
    assert.equal(result.pings[0].deviceId, 'Q-1');
    assert.equal(result.pings[0].speedMph, 28);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0].message, /out of range/);
  });

  it('normalises a RAM Tracking position and converts a kph speed unit', () => {
    const result = normaliseTrackingPayload(
      'ram_tracking',
      {
        positions: [
          {
            unitId: 'RAM-9',
            vrn: 'AB12CDE',
            lat: 51.5,
            lon: -0.12,
            speed: 30,
            speedUnit: 'kph',
            course: 180,
            ignition: 1,
            location: 'Dartford',
            utc: '2026-12-12T11:00:00Z',
          },
        ],
      },
      NOW
    );
    assert.equal(result.errors.length, 0);
    const ping = result.pings[0];
    assert.equal(ping.source, 'ram_tracking');
    assert.equal(ping.deviceId, 'RAM-9');
    assert.equal(ping.registration, 'AB12CDE');
    assert.equal(ping.speedMph, 18.6);
    assert.equal(ping.heading, 180);
    assert.equal(ping.ignitionOn, true);
    assert.equal(ping.addressLabel, 'Dartford');
    assert.equal(ping.recordedAt.toISOString(), '2026-12-12T11:00:00.000Z');
  });

  it('normalises a generic webhook and a driver check-in', () => {
    const generic = normaliseTrackingPayload('generic_webhook', [
      {
        deviceId: 'dev-1',
        registration: 'KX21 ABC',
        latitude: 51.4,
        longitude: 0.1,
        speedMph: 12,
        heading: 45,
        ignitionOn: false,
        addressLabel: 'Site gate',
        recordedAt: '2026-12-12T09:30:00Z',
      },
    ]);
    assert.equal(generic.pings[0].source, 'webhook');
    assert.equal(generic.pings[0].ignitionOn, false);
    assert.equal(generic.pings[0].addressLabel, 'Site gate');

    const driver = normaliseDriverPing({ latitude: 51.5, longitude: -0.1, speed_mph: 0 });
    assert.equal(driver.pings.length, 1);
    assert.equal(driver.pings[0].source, 'mobile_gps');
    assert.equal(driver.pings[0].deviceId, null);
    assert.equal(driver.errors.length, 0);
  });

  it('rejects an empty payload and a ping with no coordinates', () => {
    const empty = normaliseTrackingPayload('generic_webhook', {});
    assert.equal(empty.pings.length, 0);
    assert.equal(empty.errors.length, 1);
    const missing = normaliseTrackingPayload('quartix', { VehicleID: 'Q-1' });
    assert.equal(missing.pings.length, 0);
    assert.match(missing.errors[0].message, /latitude/);
  });

  it('matches a ping by device id or by registration ignoring spaces and case', () => {
    const vehicles = [
      {
        id: 'van-1',
        companyId: 'co',
        registration: 'AB12 CDE',
        trackerId: null,
        trackerDeviceId: 'Q-100',
      },
      {
        id: 'van-2',
        companyId: 'co',
        registration: 'KX21ABC',
        trackerId: 'legacy-2',
        trackerDeviceId: null,
      },
    ];
    assert.equal(matchPingToVehicle({ deviceId: 'q-100', registration: null }, vehicles)?.id, 'van-1');
    assert.equal(matchPingToVehicle({ deviceId: 'legacy-2', registration: 'AB12 CDE' }, vehicles)?.id, 'van-2');
    assert.equal(matchPingToVehicle({ deviceId: null, registration: 'ab12cde' }, vehicles)?.id, 'van-1');
    assert.equal(matchPingToVehicle({ deviceId: 'missing', registration: 'ZZ99ZZZ' }, vehicles), null);
  });
});

describe('fleet webhook authentication', () => {
  it('accepts an HMAC of the raw body and rejects a bad signature', () => {
    const rawBody = '{"latitude":51.5,"longitude":-0.1}';
    const secret = 'quartix-webhook-secret';
    const ok = verifyFleetWebhook({
      rawBody,
      signatureHeader: fleetSignature(rawBody, secret),
      envSecret: secret,
    });
    assert.equal(ok.ok, true);
    const bad = verifyFleetWebhook({
      rawBody,
      signatureHeader: 'sha256=deadbeef',
      envSecret: secret,
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.status, 401);
  });

  it('accepts a company shared secret by its stored hash', () => {
    const secret = 'company-webhook-secret-value';
    const ok = verifyFleetWebhook({
      rawBody: '{}',
      sharedSecret: secret,
      storedSecretHash: hashWebhookSecret(secret),
    });
    assert.deepEqual(ok, { ok: true, via: 'shared_stored' });
  });

  it('says when no webhook secret is configured yet', () => {
    const missing = verifyFleetWebhook({ rawBody: '{}', sharedSecret: 'anything' });
    assert.equal(missing.ok, false);
    if (!missing.ok) {
      assert.equal(missing.status, 503);
      assert.match(missing.message, /not configured/i);
    }
  });
});

describe('tracker provider readiness', () => {
  it('stays ready to connect until credentials are set, then pulls only with an API key', () => {
    const waiting = describeProvider('quartix', {}, null);
    assert.equal(waiting.statusLabel, 'Ready to connect');
    assert.equal(waiting.syncStatus, 'not_configured');
    assert.equal(waiting.credentialsConfigured, false);
    assert.match(waiting.message, /QUARTIX_API_KEY/);

    const pushOnly = describeProvider('ram_tracking', { RAM_TRACKING_WEBHOOK_SECRET: 'ram-secret-value' }, null);
    assert.equal(pushOnly.syncStatus, 'push_only');
    assert.equal(pushOnly.credentialsConfigured, true);

    const ready = describeProvider('quartix', { QUARTIX_API_KEY: 'quartix-key' }, null);
    assert.equal(ready.syncStatus, 'ready');
    assert.equal(ready.statusLabel, 'Connected');

    const switchedOff = describeProvider('quartix', { QUARTIX_API_KEY: 'quartix-key' }, { enabled: false });
    assert.equal(switchedOff.syncStatus, 'disabled');

    const generic = getFleetTrackingAdapter('generic_webhook');
    assert.equal(generic.credentialsConfigured({}), false);
    assert.match(generic.notConfiguredMessage({}), /Ready to connect/);
    const wex = describeProvider('wex_esso', {}, null);
    assert.equal(wex.statusLabel, 'Ready to connect');
    assert.match(wex.message, /CSV import works now/);
  });
});

describe('fleet movement', () => {
  it('marks a fresh fast fix as moving, a fresh stop as parked, and a stale fix as offline', () => {
    assert.equal(
      fleetMovement({
        lastLocationAt: new Date('2026-12-12T11:50:00.000Z'),
        lastSpeedMph: 32,
        ignitionOn: true,
        now: NOW,
      }),
      'moving'
    );
    assert.equal(
      fleetMovement({
        lastLocationAt: new Date('2026-12-12T11:55:00.000Z'),
        lastSpeedMph: 0,
        ignitionOn: false,
        now: NOW,
      }),
      'parked'
    );
    assert.equal(
      fleetMovement({
        lastLocationAt: new Date('2026-12-12T10:00:00.000Z'),
        lastSpeedMph: 40,
        ignitionOn: true,
        now: NOW,
      }),
      'offline'
    );
    assert.equal(fleetMovement({ lastLocationAt: null, lastSpeedMph: null, ignitionOn: null, now: NOW }), 'offline');
  });
});
