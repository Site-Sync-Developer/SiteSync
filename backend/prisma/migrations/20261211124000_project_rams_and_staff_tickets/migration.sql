-- Additive: per-job RAMS, sign-offs, and staff ticket / licence records.
-- Safe for `prisma migrate deploy` (creates tables and indexes only).

-- CreateTable
CREATE TABLE "ProjectRams" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "document_url" TEXT,
    "summary_text" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "require_sign_off_before_clock_in" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectRams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RamsSignOff" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "rams_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "signed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signer_name" TEXT NOT NULL,
    "signature_data" TEXT,

    CONSTRAINT "RamsSignOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffTicket" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ticket_type" TEXT NOT NULL,
    "card_number" TEXT,
    "issuer" TEXT,
    "issued_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "photo_url" TEXT,
    "notes" TEXT,
    "alert_30d_sent_at" TIMESTAMP(3),
    "alert_7d_sent_at" TIMESTAMP(3),
    "alert_expired_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectRams_company_id_project_id_is_active_idx" ON "ProjectRams"("company_id", "project_id", "is_active");

-- CreateIndex
CREATE INDEX "RamsSignOff_project_id_user_id_idx" ON "RamsSignOff"("project_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "RamsSignOff_rams_id_user_id_version_key" ON "RamsSignOff"("rams_id", "user_id", "version");

-- CreateIndex
CREATE INDEX "StaffTicket_company_id_expires_at_idx" ON "StaffTicket"("company_id", "expires_at");

-- AddForeignKey
ALTER TABLE "ProjectRams" ADD CONSTRAINT "ProjectRams_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectRams" ADD CONSTRAINT "ProjectRams_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectRams" ADD CONSTRAINT "ProjectRams_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsSignOff" ADD CONSTRAINT "RamsSignOff_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsSignOff" ADD CONSTRAINT "RamsSignOff_rams_id_fkey" FOREIGN KEY ("rams_id") REFERENCES "ProjectRams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsSignOff" ADD CONSTRAINT "RamsSignOff_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsSignOff" ADD CONSTRAINT "RamsSignOff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffTicket" ADD CONSTRAINT "StaffTicket_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffTicket" ADD CONSTRAINT "StaffTicket_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
