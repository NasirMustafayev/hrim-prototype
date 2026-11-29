-- CreateEnum
CREATE TYPE "CompanyPlanType" AS ENUM ('FREE', 'ADVANCED');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "employeeLimit" INTEGER,
ADD COLUMN     "jobOpeningLimit" INTEGER,
ADD COLUMN     "planType" "CompanyPlanType" NOT NULL DEFAULT 'FREE';
