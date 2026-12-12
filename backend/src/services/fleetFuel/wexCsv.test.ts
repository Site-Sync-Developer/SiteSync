import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseWexEssoCsv, planFuelCsvImport, type FuelVehicleRef } from './wexCsv';

const CSV = [
  'Transaction ID,Card Number,Transaction Date,Transaction Time,Site Name,Site Postcode,Product,Quantity,Net Amount,VAT Amount,Gross Amount,Vehicle Registration,Odometer',
  'TX1001,4532123412345678,01/12/2026,08:15,"Esso, Canary Wharf",E14 5AB,Diesel,45.2,67.80,13.56,81.36,AB12 CDE,45210',
  'TX1001,4532123412345678,01/12/2026,08:15,"Esso, Canary Wharf",E14 5AB,Diesel,45.2,67.80,13.56,81.36,AB12 CDE,45210',
  'TX1002,4111111111111111,02/12/2026,09:00,Esso Unknown,SW1A 1AA,Unleaded,10,15.00,3.00,18.00,ZZ99 ZZZ,1000',
].join('\n');

const VEHICLES: FuelVehicleRef[] = [
  { id: 'van-1', registration: 'AB12CDE', fuelCardNumber: '****5678' },
  { id: 'van-2', registration: 'KX21 ABC', fuelCardNumber: 'ESSO-VAN-12' },
];

describe('WEX / Esso CSV parser', () => {
  it('parses pounds into pence, UK dates, and quoted station names', () => {
    const parsed = parseWexEssoCsv(CSV);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.rows.length, 3);
    const first = parsed.rows[0];
    assert.equal(first.externalRef, 'wex:TX1001');
    assert.equal(first.cardNumber, '****5678');
    assert.equal(first.registration, 'AB12 CDE');
    assert.equal(first.transactionDate.toISOString(), '2026-12-01T08:15:00.000Z');
    assert.equal(first.stationName, 'Esso, Canary Wharf');
    assert.equal(first.stationPostcode, 'E14 5AB');
    assert.equal(first.fuelType, 'Diesel');
    assert.equal(first.litres, 45.2);
    assert.equal(first.netAmountPence, 6780);
    assert.equal(first.vatAmountPence, 1356);
    assert.equal(first.grossAmountPence, 8136);
    assert.equal(first.odometerMiles, 45210);
  });

  it('deduplicates on external ref and matches registration or card last 4', () => {
    const parsed = parseWexEssoCsv(CSV);
    const plan = planFuelCsvImport({
      rows: parsed.rows,
      vehicles: VEHICLES,
      existingExternalRefs: [],
    });
    assert.equal(plan.imported, 1);
    assert.equal(plan.skipped, 1);
    assert.equal(plan.unmatched, 1);
    assert.equal(plan.inserts[0].vehicleId, 'van-1');
    assert.equal(plan.inserts[0].cardNumber, '****5678');
    assert.equal(plan.inserts[1].vehicleId, null);
    assert.equal(plan.inserts[1].externalRef, 'wex:TX1002');

    const again = planFuelCsvImport({
      rows: parsed.rows,
      vehicles: VEHICLES,
      existingExternalRefs: plan.inserts.map((row) => row.externalRef),
    });
    assert.equal(again.imported, 0);
    assert.equal(again.unmatched, 0);
    assert.equal(again.skipped, 3);
    assert.equal(again.inserts.length, 0);
  });

  it('matches a card last-4 when the registration cell is empty, and leaves an ambiguous last-4 unmatched', () => {
    const csv = [
      'Card Number,Transaction Date,Gross Amount,Vehicle Registration',
      '4532123412345678,2026-12-03,20.00,',
      '4532999911115678,2026-12-03,10.00,',
    ].join('\n');
    const parsed = parseWexEssoCsv(csv);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0].netAmountPence, 2000);
    const unique = planFuelCsvImport({
      rows: [parsed.rows[0]],
      vehicles: VEHICLES,
      existingExternalRefs: [],
    });
    assert.equal(unique.imported, 1);
    assert.equal(unique.inserts[0].vehicleId, 'van-1');

    const ambiguous = planFuelCsvImport({
      rows: [parsed.rows[1]],
      vehicles: [
        { id: 'a', registration: 'AA11AAA', fuelCardNumber: '****5678' },
        { id: 'b', registration: 'BB22BBB', fuelCardNumber: '****5678' },
      ],
      existingExternalRefs: [],
    });
    assert.equal(ambiguous.unmatched, 1);
    assert.equal(ambiguous.imported, 0);
  });

  it('builds a stable external ref when the file has no transaction id', () => {
    const csv = ['Date,Registration,Net', '03/12/2026,KX21 ABC,12.50'].join('\n');
    const first = parseWexEssoCsv(csv);
    const second = parseWexEssoCsv(csv);
    assert.equal(first.rows[0].externalRef, second.rows[0].externalRef);
    assert.match(first.rows[0].externalRef, /^wex_[a-f0-9]{24}$/);
    const plan = planFuelCsvImport({
      rows: [...first.rows, ...second.rows],
      vehicles: VEHICLES,
      existingExternalRefs: [],
    });
    assert.equal(plan.imported, 1);
    assert.equal(plan.skipped, 1);
    assert.equal(plan.inserts[0].vehicleId, 'van-2');
    assert.equal(plan.inserts[0].grossAmountPence, 1250);
  });

  it('rejects a file without an amount column', () => {
    const parsed = parseWexEssoCsv('Registration,Date\nAB12 CDE,01/12/2026\n');
    assert.equal(parsed.rows.length, 0);
    assert.match(parsed.errors[0].message, /amount/);
  });
});
