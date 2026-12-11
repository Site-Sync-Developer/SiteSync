-- CreateEnum
CREATE TYPE "PlantOwnership" AS ENUM ('owned', 'hired');

-- CreateEnum
CREATE TYPE "PlantLogStatus" AS ENUM ('on_site', 'off_hire_requested', 'off_hired', 'returned');

-- CreateTable
CREATE TABLE "PlantLog" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "logged_by_user_id" TEXT NOT NULL,
    "responsible_user_id" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "ownership" "PlantOwnership" NOT NULL DEFAULT 'hired',
    "asset_tag_or_serial" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "supplier_name" TEXT,
    "hire_reference" TEXT,
    "daily_rate" DOUBLE PRECISION,
    "on_site_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expected_off_hire_at" TIMESTAMP(3),
    "off_hire_requested_at" TIMESTAMP(3),
    "off_hired_at" TIMESTAMP(3),
    "off_hire_reference" TEXT,
    "status" "PlantLogStatus" NOT NULL DEFAULT 'on_site',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlantLog_company_id_project_id_status_idx" ON "PlantLog"("company_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "PlantLog_company_id_expected_off_hire_at_idx" ON "PlantLog"("company_id", "expected_off_hire_at");

-- AddForeignKey
ALTER TABLE "PlantLog" ADD CONSTRAINT "PlantLog_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantLog" ADD CONSTRAINT "PlantLog_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantLog" ADD CONSTRAINT "PlantLog_logged_by_user_id_fkey" FOREIGN KEY ("logged_by_user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantLog" ADD CONSTRAINT "PlantLog_responsible_user_id_fkey" FOREIGN KEY ("responsible_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
