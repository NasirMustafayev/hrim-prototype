-- Add password column to Employee table
-- Step 1: Add password column as nullable first
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "password" TEXT;

-- Step 2: Set default password for existing employees
-- Using bcrypt hash of "changeme123" (salt rounds 10)
-- Employees should change their password after first login
-- This hash is: $2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi
UPDATE "Employee" 
SET "password" = '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'
WHERE "password" IS NULL;

-- Step 3: Make password required (NOT NULL)
ALTER TABLE "Employee" ALTER COLUMN "password" SET NOT NULL;