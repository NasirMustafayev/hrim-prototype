import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/** Old notifications are noise; pruning them is safe and always on. */
const NOTIFICATION_RETENTION_DAYS = envInt('CLEANUP_NOTIFICATION_DAYS', 7);

/**
 * Purging inactive companies DELETES the company and, by cascade, every employee,
 * department, job, applicant, attendance record and notification belonging to it.
 * There is no undo. It is therefore off unless explicitly switched on.
 */
const PURGE_INACTIVE_COMPANIES = process.env.CLEANUP_INACTIVE_COMPANIES === 'true';

/**
 * Reports what would be deleted without deleting it. Defaults to true, so
 * enabling the purge cannot destroy data until this is also turned off
 * deliberately.
 */
const PURGE_DRY_RUN = process.env.CLEANUP_DRY_RUN !== 'false';

/**
 * Floor on the inactivity window. The previous implementation used 14 days,
 * which deletes a customer who takes a two-week holiday.
 */
const MIN_INACTIVE_DAYS = 90;
const INACTIVE_DAYS = Math.max(envInt('CLEANUP_INACTIVE_DAYS', 365), MIN_INACTIVE_DAYS);

async function pruneNotifications() {
  const cutoff = new Date(Date.now() - NOTIFICATION_RETENTION_DAYS * DAY_MS);
  try {
    const { count } = await prisma.notification.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    if (count) console.log(`[Cleanup] Pruned ${count} notifications older than ${NOTIFICATION_RETENTION_DAYS}d`);
  } catch (error) {
    console.error('[Cleanup] Failed to prune old notifications', error);
  }
}

async function purgeInactiveCompanies() {
  if (!PURGE_INACTIVE_COMPANIES) return;

  const cutoff = new Date(Date.now() - INACTIVE_DAYS * DAY_MS);

  try {
    // A company counts as active if the company itself was touched recently OR
    // any of its users has logged in recently. Checking only the company record
    // meant a company whose lastActiveAt was never backfilled looked abandoned.
    const candidates = await prisma.company.findMany({
      where: {
        AND: [
          { OR: [{ lastActiveAt: { lt: cutoff } }, { lastActiveAt: null, createdAt: { lt: cutoff } }] },
          { users: { none: { lastLoginAt: { gte: cutoff } } } },
        ],
      },
      select: {
        id: true,
        name: true,
        createdAt: true,
        lastActiveAt: true,
        _count: { select: { users: true, employees: true, jobs: true } },
      },
    });

    if (candidates.length === 0) return;

    for (const c of candidates) {
      console.warn(
        `[Cleanup]${PURGE_DRY_RUN ? ' DRY RUN —' : ''} company "${c.name}" (${c.id}) inactive since ` +
          `${(c.lastActiveAt ?? c.createdAt).toISOString()}: ` +
          `${c._count.users} users, ${c._count.employees} employees, ${c._count.jobs} jobs would be deleted`
      );
    }

    if (PURGE_DRY_RUN) {
      console.warn(
        `[Cleanup] DRY RUN: ${candidates.length} companies matched and were NOT deleted. ` +
          `Set CLEANUP_DRY_RUN=false to delete them for real.`
      );
      return;
    }

    const { count } = await prisma.company.deleteMany({
      where: { id: { in: candidates.map((c) => c.id) } },
    });
    console.warn(`[Cleanup] Deleted ${count} inactive companies (inactive > ${INACTIVE_DAYS}d)`);
  } catch (error) {
    console.error('[Cleanup] Failed to purge inactive companies', error);
  }
}

export async function runCleanup() {
  await pruneNotifications();
  await runClockPhotoRetention();
  await purgeInactiveCompanies();
}

export function scheduleCleanup() {
  if (PURGE_INACTIVE_COMPANIES) {
    console.warn(
      `[Cleanup] Inactive-company purge is ENABLED ` +
        `(window ${INACTIVE_DAYS}d, ${PURGE_DRY_RUN ? 'dry run' : 'DELETES DATA'}).`
    );
  }
  // Deliberately not run at startup: a redeploy should never trigger deletions.
  setInterval(() => {
    void runCleanup();
  }, DAY_MS);
}

/**
 * Retention for clock-in photographs, in days.
 *
 * These are the most sensitive thing the system stores and their usefulness is
 * measured in weeks: they exist to settle "was that really me clocking in",
 * which nobody asks about a year later. Keeping them indefinitely is a liability
 * with no matching benefit, so they expire on their own.
 */
const CLOCK_PHOTO_RETENTION_DAYS = Number(process.env.CLOCK_PHOTO_RETENTION_DAYS ?? 90);

export async function runClockPhotoRetention(): Promise<number> {
  const { purgeOldClockPhotos } = await import('./clock-photo.service.js');
  const days = Number.isFinite(CLOCK_PHOTO_RETENTION_DAYS) && CLOCK_PHOTO_RETENTION_DAYS > 0
    ? CLOCK_PHOTO_RETENTION_DAYS
    : 90;
  const removed = await purgeOldClockPhotos(days);
  if (removed) {
    console.log(`[Cleanup] Removed ${removed} clock photo(s) older than ${days} days`);
  }
  return removed;
}
