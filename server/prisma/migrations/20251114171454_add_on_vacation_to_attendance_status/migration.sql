-- AlterEnum
-- Add ON_VACATION to AttendanceStatus enum
-- Note: PostgreSQL doesn't support adding enum values in a transaction, so we use IF NOT EXISTS check
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'ON_VACATION' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'AttendanceStatus')
    ) THEN
        ALTER TYPE "AttendanceStatus" ADD VALUE 'ON_VACATION';
    END IF;
END $$;
