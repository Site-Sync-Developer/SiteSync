-- Snag list: defects logged on a job, fixed on site, then signed off by the office.
-- Safe for `prisma migrate deploy`: new enums and a new table only.

CREATE TYPE "SnagStatus" AS ENUM ('open', 'in_progress', 'fixed', 'signed_off');

CREATE TYPE "SnagPriority" AS ENUM ('low', 'medium', 'high', 'urgent');

CREATE TABLE "snags" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "priority" "SnagPriority" NOT NULL DEFAULT 'medium',
    "status" "SnagStatus" NOT NULL DEFAULT 'open',
    "before_photo_url" TEXT,
    "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "after_photo_url" TEXT,
    "raised_by_id" TEXT NOT NULL,
    "assigned_to_id" TEXT,
    "due_date" TIMESTAMP(3),
    "fixed_at" TIMESTAMP(3),
    "fixed_by_id" TEXT,
    "fix_notes" TEXT,
    "signed_off_at" TIMESTAMP(3),
    "signed_off_by_id" TEXT,
    "sign_off_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "snags_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "snags_company_id_project_id_status_idx" ON "snags"("company_id", "project_id", "status");

ALTER TABLE "snags" ADD CONSTRAINT "snags_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "snags" ADD CONSTRAINT "snags_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "snags" ADD CONSTRAINT "snags_raised_by_id_fkey" FOREIGN KEY ("raised_by_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "snags" ADD CONSTRAINT "snags_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "snags" ADD CONSTRAINT "snags_fixed_by_id_fkey" FOREIGN KEY ("fixed_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "snags" ADD CONSTRAINT "snags_signed_off_by_id_fkey" FOREIGN KEY ("signed_off_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
