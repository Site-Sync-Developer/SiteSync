-- Live vehicle tracking and fuel-card transactions.
-- Safe for `prisma migrate deploy`: new enums, new tables, and nullable columns on vehicles.

CREATE TYPE "TrackerProvider" AS ENUM ('none', 'quartix', 'ram_tracking', 'generic_webhook');

CREATE TYPE "LocationPingSource" AS ENUM ('quartix', 'ram_tracking', 'webhook', 'mobile_gps', 'manual');

CREATE TYPE "FuelTransactionProvider" AS ENUM ('wex_esso', 'manual', 'csv_import');

CREATE TYPE "FleetIntegrationProvider" AS ENUM ('quartix', 'ram_tracking', 'generic_webhook', 'wex_esso');

ALTER TABLE "vehicles" ADD COLUMN "fuel_card_provider" TEXT;
ALTER TABLE "vehicles" ADD COLUMN "tracker_provider" "TrackerProvider" NOT NULL DEFAULT 'none';
ALTER TABLE "vehicles" ADD COLUMN "tracker_device_id" TEXT;
ALTER TABLE "vehicles" ADD COLUMN "last_latitude" DOUBLE PRECISION;
ALTER TABLE "vehicles" ADD COLUMN "last_longitude" DOUBLE PRECISION;
ALTER TABLE "vehicles" ADD COLUMN "last_speed_mph" DOUBLE PRECISION;
ALTER TABLE "vehicles" ADD COLUMN "last_heading" DOUBLE PRECISION;
ALTER TABLE "vehicles" ADD COLUMN "last_location_at" TIMESTAMP(3);
ALTER TABLE "vehicles" ADD COLUMN "last_location_label" TEXT;
ALTER TABLE "vehicles" ADD COLUMN "ignition_on" BOOLEAN;

CREATE INDEX "vehicles_tracker_device_id_idx" ON "vehicles"("tracker_device_id");

-- Mask any full card numbers already stored. Short refs and values that are already masked stay as they are.
UPDATE "vehicles"
SET "fuel_card_number" = '****' || RIGHT(regexp_replace("fuel_card_number", '[^0-9]', '', 'g'), 4)
WHERE "fuel_card_number" IS NOT NULL
  AND regexp_replace("fuel_card_number", '[\s-]', '', 'g') ~ '^[0-9]{12,19}$';

CREATE TABLE "vehicle_location_pings" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "speed_mph" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "ignition_on" BOOLEAN,
    "address_label" TEXT,
    "source" "LocationPingSource" NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_location_pings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "fuel_transactions" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "vehicle_id" TEXT,
    "driver_id" TEXT,
    "card_number" TEXT NOT NULL,
    "provider" "FuelTransactionProvider" NOT NULL,
    "transaction_date" TIMESTAMP(3) NOT NULL,
    "station_name" TEXT,
    "station_postcode" TEXT,
    "fuel_type" TEXT,
    "litres" DOUBLE PRECISION,
    "net_amount_pence" INTEGER NOT NULL,
    "vat_amount_pence" INTEGER,
    "gross_amount_pence" INTEGER NOT NULL,
    "odometer_miles" INTEGER,
    "external_ref" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fuel_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "fleet_integration_configs" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "provider" "FleetIntegrationProvider" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "webhook_secret_hash" TEXT,
    "api_base_url" TEXT,
    "last_sync_at" TIMESTAMP(3),
    "last_sync_status" TEXT,
    "last_sync_error" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fleet_integration_configs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "vehicle_location_pings_company_id_vehicle_id_recorded_at_idx" ON "vehicle_location_pings"("company_id", "vehicle_id", "recorded_at");

CREATE UNIQUE INDEX "fuel_transactions_company_id_external_ref_key" ON "fuel_transactions"("company_id", "external_ref");
CREATE INDEX "fuel_transactions_company_id_transaction_date_idx" ON "fuel_transactions"("company_id", "transaction_date");
CREATE INDEX "fuel_transactions_company_id_vehicle_id_idx" ON "fuel_transactions"("company_id", "vehicle_id");

CREATE UNIQUE INDEX "fleet_integration_configs_company_id_provider_key" ON "fleet_integration_configs"("company_id", "provider");

ALTER TABLE "vehicle_location_pings" ADD CONSTRAINT "vehicle_location_pings_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vehicle_location_pings" ADD CONSTRAINT "vehicle_location_pings_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fuel_transactions" ADD CONSTRAINT "fuel_transactions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "fuel_transactions" ADD CONSTRAINT "fuel_transactions_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fuel_transactions" ADD CONSTRAINT "fuel_transactions_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "fleet_integration_configs" ADD CONSTRAINT "fleet_integration_configs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
