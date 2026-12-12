-- Staff CSCS HS&E revision attempts.
-- Safe for `prisma migrate deploy`: new enum and a new table only.

CREATE TYPE "TrainingAttemptMode" AS ENUM ('TOPIC_QUIZ', 'MOCK_EXAM');

CREATE TABLE "training_attempts" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "mode" "TrainingAttemptMode" NOT NULL,
    "topic_id" TEXT,
    "total_questions" INTEGER NOT NULL,
    "correct_count" INTEGER NOT NULL,
    "score_percent" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "duration_seconds" INTEGER,
    "topic_breakdown" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_attempts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "training_attempts_company_id_user_id_created_at_idx" ON "training_attempts"("company_id", "user_id", "created_at");

CREATE INDEX "training_attempts_company_id_created_at_idx" ON "training_attempts"("company_id", "created_at");

ALTER TABLE "training_attempts" ADD CONSTRAINT "training_attempts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "training_attempts" ADD CONSTRAINT "training_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
