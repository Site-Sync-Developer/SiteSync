import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateBulkVehicleImport } from './bulkImport';

describe('bulk vehicle import validation', () => {
  it('accepts a fleet row, masks a PAN, and keeps a card reference', () => {
    const result = validateBulkVehicleImport(
      {
        vehicles: [
          {
            registration: ' ab12 cde ',
            make: 'Ford',
            model: 'Transit',
            companyName: 'Ideal Surfaces',
            trackerProvider: 'Quartix',
            trackerDeviceId: 'Q-100',
            fuelCardNumber: '4532 1234 1234 5678',
            assignedDriverEmail: 'Driver@Example.com',
          },
          {
            registration: 'KX21ABC',
            fuel_card_number: 'ESSO-VAN-12',
            tracker_provider: 'ram_tracking',
          },
        ],
      },
      { expectedCompanyName: 'ideal surfaces' }
    );
    assert.deepEqual(result.errors, []);
    assert.equal(result.vehicles.length, 2);
    assert.equal(result.vehicles[0].registration, 'AB12 CDE');
    assert.equal(result.vehicles[0].trackerProvider, 'quartix');
    assert.equal(result.vehicles[0].trackerDeviceId, 'Q-100');
    assert.equal(result.vehicles[0].fuelCardNumber, '****5678');
    assert.equal(result.vehicles[0].assignedDriverEmail, 'driver@example.com');
    assert.equal(result.vehicles[1].fuelCardNumber, 'ESSO-VAN-12');
    assert.equal(result.vehicles[1].trackerProvider, 'ram_tracking');
    assert.equal(result.vehicles[1].assignedDriverEmail, undefined);
  });

  it('accepts a raw array and a 23-vehicle batch', () => {
    const vehicles = Array.from({ length: 23 }, (_, index) => ({
      registration: `AB${String(index + 1).padStart(2, '0')} CDE`,
      make: 'Ford',
      model: 'Transit',
    }));
    const result = validateBulkVehicleImport(vehicles);
    assert.deepEqual(result.errors, []);
    assert.equal(result.vehicles.length, 23);
    assert.equal(result.vehicles[22].registration, 'AB23 CDE');
  });

  it('rejects a missing registration, a bad provider, a bad email, and an in-file duplicate', () => {
    const result = validateBulkVehicleImport([
      { make: 'Ford' },
      { registration: 'AB12 CDE', trackerProvider: 'geotab' },
      { registration: 'KX21 ABC', assignedDriverEmail: 'not-an-email' },
      { registration: 'AB12CDE', make: 'Vauxhall' },
    ]);
    assert.equal(result.vehicles.length, 0);
    assert.deepEqual(
      result.errors.map((error) => error.message),
      [
        'registration is required',
        'trackerProvider must be none, quartix, ram_tracking, or generic_webhook',
        'assignedDriverEmail is invalid',
        'Duplicate registration AB12CDE',
      ]
    );
  });

  it('rejects a company name that is not the active company and a payload that is not a list', () => {
    const mismatch = validateBulkVehicleImport(
      [{ registration: 'AB12 CDE', companyName: 'Other Ltd' }],
      { expectedCompanyName: 'Ideal Surfaces' }
    );
    assert.equal(mismatch.vehicles.length, 0);
    assert.equal(mismatch.errors[0].message, 'companyName does not match the active company');

    const missing = validateBulkVehicleImport({ registration: 'AB12 CDE' });
    assert.equal(missing.errors[0].message, 'Provide a vehicles array');
    const empty = validateBulkVehicleImport([]);
    assert.equal(empty.errors[0].message, 'vehicles must not be empty');
  });

  it('rejects a registration that will not fit the vehicle column', () => {
    const result = validateBulkVehicleImport([{ registration: 'THIS REGISTRATION IS TOO LONG' }]);
    assert.equal(result.vehicles.length, 0);
    assert.equal(result.errors[0].message, 'registration is too long');
  });
});
