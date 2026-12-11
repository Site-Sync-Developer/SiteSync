-- Additive: on-site variations / daywork sign-off. Safe for `prisma migrate deploy`.

CREATE TYPE "VariationStatus" AS ENUM ('submitted', 'approved', 'priced', 'invoiced', 'rejected');

CREATE TABLE "Variation" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "submitted_by_user_id" TEXT NOT NULL,
    "reviewed_by_user_id" TEXT,
    "variation_number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "instructed_by" TEXT,
    "labour_hours" DOUBLE PRECISION,
    "materials_summary" TEXT,
    "estimated_value" DOUBLE PRECISION,
    "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "client_signer_name" TEXT,
    "client_signature_data" TEXT,
    "client_signed_at" TIMESTAMP(3),
    "status" "VariationStatus" NOT NULL DEFAULT 'submitted',
    "office_notes" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Variation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Variation_project_id_variation_number_key" ON "Variation"("project_id", "variation_number");

CREATE INDEX "Variation_company_id_project_id_created_at_idx" ON "Variation"("company_id", "project_id", "created_at");

CREATE INDEX "Variation_company_id_status_idx" ON "Variation"("company_id", "status");

ALTER TABLE "Variation" ADD CONSTRAINT "Variation_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Variation" ADD CONSTRAINT "Variation_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Variation" ADD CONSTRAINT "Variation_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Variation" ADD CONSTRAINT "Variation_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
