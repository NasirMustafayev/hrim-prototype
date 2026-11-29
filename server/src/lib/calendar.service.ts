import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Azerbaijan's fixed-date public holidays.
 *
 * Seeded for a new company so absence and payroll are right on day one. Marked
 * recurring because these fall on the same calendar date every year.
 *
 * The two religious holidays — Ramazan and Qurban Bayram, two days each — follow
 * the lunar calendar and move by roughly eleven days a year, so they cannot be
 * expressed as a fixed date and are not seeded. They are added per year, either
 * by the company or by the admin portal.
 */
export const AZ_FIXED_HOLIDAYS: Array<{ month: number; day: number; name: string }> = [
  { month: 1, day: 1, name: 'New Year' },
  { month: 1, day: 2, name: 'New Year' },
  { month: 1, day: 20, name: 'Martyrs’ Day' },
  { month: 3, day: 8, name: 'International Women’s Day' },
  { month: 3, day: 20, name: 'Novruz' },
  { month: 3, day: 21, name: 'Novruz' },
  { month: 3, day: 22, name: 'Novruz' },
  { month: 3, day: 23, name: 'Novruz' },
  { month: 3, day: 24, name: 'Novruz' },
  { month: 5, day: 9, name: 'Victory over Fascism Day' },
  { month: 5, day: 28, name: 'Independence Day' },
  { month: 6, day: 15, name: 'National Salvation Day' },
  { month: 6, day: 26, name: 'Armed Forces Day' },
  { month: 11, day: 8, name: 'Victory Day' },
  { month: 11, day: 9, name: 'State Flag Day' },
  { month: 12, day: 31, name: 'Solidarity Day of World Azerbaijanis' },
];

/** A calendar day at UTC midnight, matching how attendance dates are stored. */
export function utcDay(year: number, month1: number, day: number): Date {
  return new Date(Date.UTC(year, month1 - 1, day, 0, 0, 0, 0));
}

export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Seed a company's holiday calendar.
 *
 * Idempotent: skips any date already present, so it can be re-run to top up a
 * calendar after a company was created before this existed.
 */
export async function seedCompanyHolidays(companyId: string, country: string, year: number) {
  if (country !== 'AZ') return 0;

  const rows = AZ_FIXED_HOLIDAYS.map((h) => ({
    companyId,
    date: utcDay(year, h.month, h.day),
    name: h.name,
    recurring: true,
  }));

  const result = await prisma.holiday.createMany({ data: rows, skipDuplicates: true });
  return result.count;
}

/**
 * Every non-working calendar date in a range, as YYYY-MM-DD keys.
 *
 * Recurring holidays are stored once against the year they were seeded for, so
 * they are matched on month and day rather than on the full date — otherwise a
 * calendar seeded in 2025 would stop working in 2026.
 */
export async function getHolidayMap(
  companyId: string,
  from: Date,
  to: Date
): Promise<Map<string, string>> {
  const holidays = await prisma.holiday.findMany({
    where: { companyId },
    select: { date: true, name: true, recurring: true },
  });

  const map = new Map<string, string>();
  const startYear = from.getUTCFullYear();
  const endYear = to.getUTCFullYear();

  for (const h of holidays) {
    if (h.recurring) {
      for (let year = startYear; year <= endYear; year++) {
        const d = utcDay(year, h.date.getUTCMonth() + 1, h.date.getUTCDate());
        if (d >= from && d <= to) map.set(toDateKey(d), h.name);
      }
    } else if (h.date >= from && h.date <= to) {
      map.set(toDateKey(h.date), h.name);
    }
  }

  return map;
}

export interface WorkingDayCount {
  expectedDays: number;
  holidayDays: number;
  /** Every working date in the range, for callers that need to iterate. */
  workingDates: Date[];
}

/**
 * Count the days an employee was actually expected to attend.
 *
 * `workingDays` uses ISO weekday numbering (Monday = 1 … Sunday = 7), matching
 * Company.workingDays. A holiday that falls on a non-working day is not counted
 * twice.
 */
export function countWorkingDays(
  from: Date,
  to: Date,
  workingDays: number[],
  holidays: Map<string, string>
): WorkingDayCount {
  const week = workingDays.length ? workingDays : [1, 2, 3, 4, 5];
  const workingDates: Date[] = [];
  let holidayDays = 0;

  const cursor = new Date(from.getTime());
  while (cursor <= to) {
    // getUTCDay gives Sunday = 0; ISO wants Sunday = 7.
    const iso = cursor.getUTCDay() === 0 ? 7 : cursor.getUTCDay();
    if (week.includes(iso)) {
      if (holidays.has(toDateKey(cursor))) {
        holidayDays++;
      } else {
        workingDates.push(new Date(cursor.getTime()));
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { expectedDays: workingDates.length, holidayDays, workingDates };
}

/**
 * Working days consumed by a leave request — what the balance is charged.
 *
 * Weekends and public holidays inside a leave period are not deducted from an
 * entitlement, which is why this cannot be a plain date subtraction.
 */
export async function countLeaveDays(
  companyId: string,
  from: Date,
  to: Date,
  workingDays: number[]
): Promise<number> {
  const holidays = await getHolidayMap(companyId, from, to);
  return countWorkingDays(from, to, workingDays, holidays).expectedDays;
}
