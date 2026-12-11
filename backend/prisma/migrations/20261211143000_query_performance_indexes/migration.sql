-- Additive indexes for hot list, attendance, chat, and auth lookups.
-- Safe for `prisma migrate deploy`: creates indexes only, no table rewrites or data changes.
-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_company_id_idx" ON "User"("company_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_company_id_deleted_at_idx" ON "User"("company_id", "deleted_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "company_memberships_company_id_idx" ON "company_memberships"("company_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_company_id_deleted_at_idx" ON "Project"("company_id", "deleted_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_supervisor_id_idx" ON "Project"("supervisor_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_assigned_staff_id_idx" ON "Project"("assigned_staff_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_created_by_user_id_idx" ON "Project"("created_by_user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_assigned_staff_ids_idx" ON "Project" USING GIN ("assigned_staff_ids");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "company_invitations_company_id_idx" ON "company_invitations"("company_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "company_invitations_email_idx" ON "company_invitations"("email");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TimeEntry_user_id_sign_in_at_idx" ON "TimeEntry"("user_id", "sign_in_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "TimeEntry_project_id_idx" ON "TimeEntry"("project_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Conversation_company_id_updated_at_idx" ON "Conversation"("company_id", "updated_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Conversation_project_id_idx" ON "Conversation"("project_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ConversationParticipant_user_id_idx" ON "ConversationParticipant"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Message_conversation_id_created_at_idx" ON "Message"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Notification_user_id_created_at_idx" ON "Notification"("user_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Notification_user_id_read_idx" ON "Notification"("user_id", "read");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "JobCompletion_user_id_idx" ON "JobCompletion"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "JobCompletion_project_id_status_idx" ON "JobCompletion"("project_id", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Incident_user_id_idx" ON "Incident"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Incident_project_id_idx" ON "Incident"("project_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Incident_status_severity_idx" ON "Incident"("status", "severity");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Incident_created_at_idx" ON "Incident"("created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Document_user_id_idx" ON "Document"("user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OnboardingRecord_completed_at_idx" ON "OnboardingRecord"("completed_at");
