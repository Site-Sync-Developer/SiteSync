ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "assigned_staff_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "Project"
SET "assigned_staff_ids" = ARRAY["assigned_staff_id"]
WHERE "assigned_staff_id" IS NOT NULL AND cardinality("assigned_staff_ids") = 0;
