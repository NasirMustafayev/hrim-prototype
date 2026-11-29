import { CompanyPlanType } from '@prisma/client';

export const FREE_EMPLOYEE_LIMIT = 10;
export const FREE_JOB_LIMIT = 1;

type CompanyLike = {
  planType: CompanyPlanType;
  employeeLimit: number | null | undefined;
  jobOpeningLimit: number | null | undefined;
  planExpiresAt?: Date | null;
};

export function getCompanyLimits(company: CompanyLike) {
  const employeeLimit = company.employeeLimit ?? (company.planType === 'FREE' ? FREE_EMPLOYEE_LIMIT : null);
  const jobOpeningLimit = company.jobOpeningLimit ?? (company.planType === 'FREE' ? FREE_JOB_LIMIT : null);
  return { employeeLimit, jobOpeningLimit };
}

export function isFreePlan(company: CompanyLike) {
  return company.planType === 'FREE';
}

export async function enforceFreeLimits(prisma: any, companyId: string) {
  // Close jobs beyond free limit
  const jobs = await prisma.job.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true },
  });
  const extraJobs = jobs.slice(FREE_JOB_LIMIT);
  if (extraJobs.length) {
    await prisma.job.updateMany({
      where: { id: { in: extraJobs.map((j: any) => j.id) } },
      data: { status: 'CLOSED' },
    });
  }

  // Deactivate employees beyond free limit
  const employees = await prisma.employee.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  const extraEmployees = employees.slice(FREE_EMPLOYEE_LIMIT);
  if (extraEmployees.length) {
    await prisma.employee.updateMany({
      where: { id: { in: extraEmployees.map((e: any) => e.id) } },
      data: { status: 'INACTIVE' },
    });
  }
}

/**
 * The plan a company actually has right now.
 *
 * planExpiresAt was written by the admin portal and shown to the user, but
 * nothing ever read it: a company whose paid term ended kept every ADVANCED
 * feature indefinitely. Expiry is evaluated on read rather than by a scheduled
 * job so it cannot be missed if the job does not run.
 */
export function effectivePlan(company: {
  planType: CompanyPlanType;
  planExpiresAt?: Date | null;
}): CompanyPlanType {
  if (company.planType !== 'ADVANCED') return company.planType;
  if (company.planExpiresAt && company.planExpiresAt.getTime() < Date.now()) return 'FREE';
  return 'ADVANCED';
}

export function isPlanExpired(company: {
  planType: CompanyPlanType;
  planExpiresAt?: Date | null;
}): boolean {
  return company.planType === 'ADVANCED' && effectivePlan(company) === 'FREE';
}
