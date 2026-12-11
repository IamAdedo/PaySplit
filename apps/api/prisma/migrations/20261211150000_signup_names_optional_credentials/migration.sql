-- Signup now collects first/last name and email only. Phone and password are
-- filled in later (phone in profile setup, password via /auth/set-password).
ALTER TABLE "users" ADD COLUMN "first_name" TEXT,
ADD COLUMN "last_name" TEXT,
ALTER COLUMN "phone" DROP NOT NULL,
ALTER COLUMN "password_hash" DROP NOT NULL;
