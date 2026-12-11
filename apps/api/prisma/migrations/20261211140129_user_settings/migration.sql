-- AlterTable
ALTER TABLE "users" ADD COLUMN     "expected_salary_day" INTEGER,
ADD COLUMN     "notification_prefs" JSONB NOT NULL DEFAULT '{}';
