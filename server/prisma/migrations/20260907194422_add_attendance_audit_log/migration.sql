-- CreateEnum
CREATE TYPE "AttendanceAuditAction" AS ENUM ('CHECK_IN', 'CHECK_OUT', 'MARK_ON_LEAVE', 'MARK_ON_VACATION', 'CLEAR');

-- CreateEnum
CREATE TYPE "AttendanceAuditActor" AS ENUM ('EMPLOYEE', 'USER', 'SYSTEM');

-- CreateTable
CREATE TABLE "AttendanceAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "attendanceId" TEXT,
    "employeeId" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "action" "AttendanceAuditAction" NOT NULL,
    "actorType" "AttendanceAuditActor" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AttendanceAuditLog_companyId_createdAt_idx" ON "AttendanceAuditLog"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "AttendanceAuditLog_employeeId_date_idx" ON "AttendanceAuditLog"("employeeId", "date");

-- CreateIndex
CREATE INDEX "AttendanceAuditLog_attendanceId_idx" ON "AttendanceAuditLog"("attendanceId");

-- AddForeignKey
ALTER TABLE "AttendanceAuditLog" ADD CONSTRAINT "AttendanceAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
