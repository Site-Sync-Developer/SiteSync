-- Additive: per-job works list, and the timestamp that records when a variation was agreed onto it.

ALTER TABLE "Variation" ADD COLUMN "added_to_works_at" TIMESTAMP(3);

CREATE TYPE "ProjectWorkItemStatus" AS ENUM ('pending', 'in_progress', 'completed');

CREATE TABLE "ProjectWorkItem" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "variation_id" TEXT,
    "variation_number" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ProjectWorkItemStatus" NOT NULL DEFAULT 'pending',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "added_by_user_id" TEXT,
    "completed_by_user_id" TEXT,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectWorkItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectWorkItem_variation_id_key" ON "ProjectWorkItem"("variation_id");

CREATE INDEX "ProjectWorkItem_company_id_project_id_sort_order_idx" ON "ProjectWorkItem"("company_id", "project_id", "sort_order");

CREATE INDEX "ProjectWorkItem_project_id_status_idx" ON "ProjectWorkItem"("project_id", "status");

ALTER TABLE "ProjectWorkItem" ADD CONSTRAINT "ProjectWorkItem_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectWorkItem" ADD CONSTRAINT "ProjectWorkItem_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProjectWorkItem" ADD CONSTRAINT "ProjectWorkItem_variation_id_fkey" FOREIGN KEY ("variation_id") REFERENCES "Variation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ProjectWorkItem" ADD CONSTRAINT "ProjectWorkItem_added_by_user_id_fkey" FOREIGN KEY ("added_by_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ProjectWorkItem" ADD CONSTRAINT "ProjectWorkItem_completed_by_user_id_fkey" FOREIGN KEY ("completed_by_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
