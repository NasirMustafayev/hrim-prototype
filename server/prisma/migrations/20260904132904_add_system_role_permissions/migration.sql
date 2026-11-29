-- CreateTable
CREATE TABLE "SystemRolePermission" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemRolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SystemRolePermission_companyId_idx" ON "SystemRolePermission"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "SystemRolePermission_companyId_role_key" ON "SystemRolePermission"("companyId", "role");

-- AddForeignKey
ALTER TABLE "SystemRolePermission" ADD CONSTRAINT "SystemRolePermission_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
