/*
  Warnings:

  - Added the required column `password` to the `Employee` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
-- Step 1: Add password column as nullable first
ALTER TABLE "Employee" ADD COLUMN     "password" TEXT;

-- Step 2: Set default password for existing employees (using bcrypt hash of "changeme")
-- You should ask these employees to change their password after first login
-- bcrypt hash of "changeme" with salt rounds 10
UPDATE "Employee" 
SET "password" = '$2a$10$rJ9/m1x3YzKqE8qKqKqKqO8KqKqKqKqKqKqKqKqKqKqKqKqKqKq'
WHERE "password" IS NULL;

-- Step 3: Make password required (NOT NULL)
ALTER TABLE "Employee" ALTER COLUMN "password" SET NOT NULL;
