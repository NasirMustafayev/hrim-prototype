import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function extractName(title?: string | null, pattern?: RegExp) {
  if (!title) return null;
  if (!pattern) return title.trim();
  const match = title.match(pattern);
  return match?.[1]?.trim() || null;
}

function extractJobTitle(title?: string | null) {
  if (!title) return null;
  const parts = title.split(/\s+for\s+/i);
  if (parts.length <= 1) return null;
  return parts.slice(1).join(' for ').trim() || null;
}

async function main() {
  const notifications = await prisma.notification.findMany({
    select: { id: true, type: true, title: true, data: true },
  });

  let updated = 0;
  for (const notification of notifications) {
    const data = (notification.data as Record<string, unknown> | null) || {};
    let newTitle: string | null = null;

    if (notification.type === 'NEW_APPLICANT') {
      newTitle =
        (typeof data.jobTitle === 'string' && data.jobTitle.trim()) ? data.jobTitle :
        (typeof data.job === 'string' && data.job.trim()) ? data.job :
        extractJobTitle(notification.title);
    } else if (notification.type === 'CHECK_IN') {
      newTitle =
        (typeof data.employeeName === 'string' && data.employeeName.trim()) ? data.employeeName :
        extractName(notification.title, /^(.*)\s+checked in$/i);
    } else if (notification.type === 'CHECK_OUT') {
      newTitle =
        (typeof data.employeeName === 'string' && data.employeeName.trim()) ? data.employeeName :
        extractName(notification.title, /^(.*)\s+checked out$/i);
    } else if (notification.type === 'NEW_EMPLOYEE') {
      newTitle =
        (typeof data.employeeName === 'string' && data.employeeName.trim()) ? data.employeeName :
        extractName(notification.title, /^(.*)\s+was added$/i);
    }

    if (!newTitle || notification.title === newTitle) continue;

    await prisma.notification.update({
      where: { id: notification.id },
      data: { title: newTitle },
    });
    updated += 1;
  }

  console.log(`Normalized ${updated} notifications.`);
}

main()
  .catch((error) => {
    console.error('Normalization failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
