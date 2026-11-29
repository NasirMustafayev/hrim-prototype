import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const notifications = await prisma.notification.findMany({
    select: { id: true, type: true, title: true, data: true },
  });

  let updated = 0;

  for (const notification of notifications) {
    const data = (notification.data as Record<string, unknown> | null) || {};
    let dirty = false;

    if (notification.type === 'NEW_APPLICANT') {
      const jobId = typeof data.jobId === 'string' ? data.jobId : null;
      const applicantId = typeof data.applicantId === 'string' ? data.applicantId : null;

      if (!data.jobTitle) {
        let jobTitle: string | null = null;
        if (jobId) {
          const job = await prisma.job.findUnique({ where: { id: jobId }, select: { title: true } });
          jobTitle = job?.title || null;
        }
        if (!jobTitle && notification.title) {
          jobTitle = notification.title;
        }
        if (jobTitle) {
          data.jobTitle = jobTitle;
          dirty = true;
        }
      }

      if (!data.applicantName && applicantId) {
        const applicant = await prisma.applicant.findUnique({
          where: { id: applicantId },
          select: { name: true },
        });
        if (applicant?.name) {
          data.applicantName = applicant.name;
          dirty = true;
        }
      }
    }

    if (notification.type === 'CHECK_IN' || notification.type === 'CHECK_OUT' || notification.type === 'NEW_EMPLOYEE') {
      const employeeId = typeof data.employeeId === 'string' ? data.employeeId : null;
      if (!data.employeeName) {
        let employeeName: string | null = null;
        if (employeeId) {
          const employee = await prisma.employee.findUnique({
            where: { id: employeeId },
            select: { name: true },
          });
          employeeName = employee?.name || null;
        }
        if (!employeeName && notification.title) {
          employeeName = notification.title;
        }
        if (employeeName) {
          data.employeeName = employeeName;
          dirty = true;
        }
      }
    }

    if (!dirty) continue;

    await prisma.notification.update({
      where: { id: notification.id },
      data: { data },
    });
    updated += 1;
  }

  console.log(`Backfilled notification data on ${updated} records.`);
}

main()
  .catch((error) => {
    console.error('Backfill failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
