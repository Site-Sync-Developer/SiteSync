-- Additive: company vehicles and driver handover history (including responsibility sign-off).

CREATE TABLE "vehicles" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "make" TEXT,
    "model" TEXT,
    "nickname" TEXT,
    "fuel_card_number" TEXT,
    "tracker_id" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_user_id" TEXT,
    "assigned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "vehicle_assignment_history" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_by_user_id" TEXT,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMP(3),
    "notes" TEXT,
    "acknowledged_at" TIMESTAMP(3),
    "condition_notes" TEXT,

    CONSTRAINT "vehicle_assignment_history_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "vehicles_company_id_registration_key" ON "vehicles"("company_id", "registration");
CREATE INDEX "vehicles_company_id_is_active_idx" ON "vehicles"("company_id", "is_active");
CREATE INDEX "vehicles_assigned_user_id_idx" ON "vehicles"("assigned_user_id");
CREATE INDEX "vehicle_assignment_history_vehicle_id_assigned_at_idx" ON "vehicle_assignment_history"("vehicle_id", "assigned_at");

ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_assigned_user_id_fkey" FOREIGN KEY ("assigned_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "vehicle_assignment_history" ADD CONSTRAINT "vehicle_assignment_history_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vehicle_assignment_history" ADD CONSTRAINT "vehicle_assignment_history_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vehicle_assignment_history" ADD CONSTRAINT "vehicle_assignment_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vehicle_assignment_history" ADD CONSTRAINT "vehicle_assignment_history_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
