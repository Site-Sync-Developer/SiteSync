-- Additive material lists + per-company Contracts Manager recipient.
-- Safe for `prisma migrate deploy`: new nullable columns, new enums, new tables only.

CREATE TYPE "MaterialListStatus" AS ENUM ('submitted', 'ordered', 'delivered', 'cancelled');

CREATE TYPE "MaterialListPriority" AS ENUM ('normal', 'urgent');

ALTER TABLE "Company" ADD COLUMN "contracts_manager_email" TEXT;
ALTER TABLE "Company" ADD COLUMN "contracts_manager_name" TEXT;

CREATE TABLE "material_lists" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "submitted_by_user_id" TEXT NOT NULL,
    "status" "MaterialListStatus" NOT NULL DEFAULT 'submitted',
    "priority" "MaterialListPriority" NOT NULL DEFAULT 'normal',
    "needed_by" TIMESTAMP(3),
    "deliver_by_note" TEXT,
    "notes" TEXT,
    "manager_notes" TEXT,
    "emailed_to" TEXT,
    "emailed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "material_lists_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "material_list_items" (
    "id" TEXT NOT NULL,
    "material_list_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "notes" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "material_list_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "material_lists_company_id_project_id_created_at_idx" ON "material_lists"("company_id", "project_id", "created_at");

CREATE INDEX "material_list_items_material_list_id_idx" ON "material_list_items"("material_list_id");

ALTER TABLE "material_lists" ADD CONSTRAINT "material_lists_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "material_lists" ADD CONSTRAINT "material_lists_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "material_lists" ADD CONSTRAINT "material_lists_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "material_list_items" ADD CONSTRAINT "material_list_items_material_list_id_fkey" FOREIGN KEY ("material_list_id") REFERENCES "material_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
