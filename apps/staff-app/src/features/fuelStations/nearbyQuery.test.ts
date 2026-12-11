import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEX_UK_STATION_FINDER_URL } from './constants.ts';
import {
  DEFAULT_NEARBY_RADIUS_KM,
  buildNearbyFuelStationsPath,
  nearbyFuelStationsQueryWithDefaults,
} from './nearbyQuery.ts';

test('WEX finder URL is the official UK e-route page', () => {
  assert.equal(WEX_UK_STATION_FINDER_URL, 'https://www.erouteonline.com/v7/wexuk/');
});

test('nearby path targets /fuel-stations/nearby with lat and lng', () => {
  const path = buildNearbyFuelStationsPath({ latitude: 51.5074, longitude: -0.1278 });
  assert.equal(path, '/fuel-stations/nearby?lat=51.5074&lng=-0.1278');
});

test('nearby path includes an explicit radius', () => {
  const path = buildNearbyFuelStationsPath({
    latitude: 53.48,
    longitude: -2.24,
    radiusKm: 10,
  });
  assert.equal(path, '/fuel-stations/nearby?lat=53.48&lng=-2.24&radiusKm=10');
});

test('defaults fill a 25km radius without overriding a caller radius', () => {
  assert.equal(
    nearbyFuelStationsQueryWithDefaults({ latitude: 52.48, longitude: -1.9 }).radiusKm,
    DEFAULT_NEARBY_RADIUS_KM
  );
  assert.equal(
    nearbyFuelStationsQueryWithDefaults({ latitude: 52.48, longitude: -1.9, radiusKm: 8 }).radiusKm,
    8
  );
});

test('nearby path rejects coordinates and radii that are not usable', () => {
  assert.throws(() => buildNearbyFuelStationsPath({ latitude: 91, longitude: 0 }));
  assert.throws(() => buildNearbyFuelStationsPath({ latitude: 0, longitude: -181 }));
  assert.throws(() => buildNearbyFuelStationsPath({ latitude: 0, longitude: 0, radiusKm: 0 }));
});
