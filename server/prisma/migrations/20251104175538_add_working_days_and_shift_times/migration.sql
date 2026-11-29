-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "shiftEndTime" TEXT,
ADD COLUMN     "shiftStartTime" TEXT,
ADD COLUMN     "workingDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[];
