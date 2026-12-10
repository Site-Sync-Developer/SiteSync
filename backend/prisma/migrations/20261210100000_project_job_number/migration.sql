ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "job_number" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Project_company_id_job_number_key"
  ON "Project"("company_id", "job_number");
