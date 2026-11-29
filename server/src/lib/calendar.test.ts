import { describe, expect, it } from 'vitest';
import { AZ_FIXED_HOLIDAYS, countWorkingDays, toDateKey, utcDay } from './calendar.service.js';

const MON_TO_FRI = [1, 2, 3, 4, 5];

describe('countWorkingDays', () => {
  it('excludes weekends', () => {
    // 1–30 September 2026: 22 weekdays.
    const { expectedDays } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 30),
      MON_TO_FRI,
      new Map()
    );
    expect(expectedDays).toBe(22);
  });

  it('excludes public holidays that fall on a working day', () => {
    const holidays = new Map([['2026-09-03', 'Test holiday']]);
    const { expectedDays, holidayDays } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 30),
      MON_TO_FRI,
      holidays
    );
    expect(expectedDays).toBe(21);
    expect(holidayDays).toBe(1);
  });

  it('does not double-count a holiday that falls on a weekend', () => {
    // 2026-09-05 is a Saturday.
    const holidays = new Map([['2026-09-05', 'Weekend holiday']]);
    const { expectedDays, holidayDays } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 30),
      MON_TO_FRI,
      holidays
    );
    expect(expectedDays).toBe(22);
    expect(holidayDays).toBe(0);
  });

  it('honours a six-day working week', () => {
    const { expectedDays } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 30),
      [1, 2, 3, 4, 5, 6],
      new Map()
    );
    expect(expectedDays).toBe(26);
  });

  it('treats Sunday as ISO day 7, not day 0', () => {
    // 2026-09-06 is a Sunday; a Sunday-only week must find exactly it.
    const { expectedDays, workingDates } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 7),
      [7],
      new Map()
    );
    expect(expectedDays).toBe(1);
    expect(toDateKey(workingDates[0])).toBe('2026-09-06');
  });

  it('defaults to Monday–Friday when a company has no working days set', () => {
    const { expectedDays } = countWorkingDays(
      utcDay(2026, 9, 1),
      utcDay(2026, 9, 30),
      [],
      new Map()
    );
    expect(expectedDays).toBe(22);
  });

  it('counts a single day range', () => {
    const { expectedDays } = countWorkingDays(
      utcDay(2026, 9, 9),
      utcDay(2026, 9, 9),
      MON_TO_FRI,
      new Map()
    );
    expect(expectedDays).toBe(1);
  });

  it('loses five working days across Novruz, which is the whole point', () => {
    // 20–24 March 2026 fall Friday to Tuesday.
    const novruz = new Map(
      ['2026-03-20', '2026-03-21', '2026-03-22', '2026-03-23', '2026-03-24'].map((d) => [
        d,
        'Novruz',
      ])
    );
    const without = countWorkingDays(
      utcDay(2026, 3, 1),
      utcDay(2026, 3, 31),
      MON_TO_FRI,
      new Map()
    );
    const with_ = countWorkingDays(utcDay(2026, 3, 1), utcDay(2026, 3, 31), MON_TO_FRI, novruz);
    // Three of the five are weekdays.
    expect(without.expectedDays - with_.expectedDays).toBe(3);
  });
});

describe('AZ_FIXED_HOLIDAYS', () => {
  it('covers the statutory fixed-date holidays', () => {
    expect(AZ_FIXED_HOLIDAYS.length).toBe(16);
  });

  it('includes all five days of Novruz', () => {
    const novruz = AZ_FIXED_HOLIDAYS.filter((h) => h.name === 'Novruz');
    expect(novruz.map((h) => h.day).sort((a, b) => a - b)).toEqual([20, 21, 22, 23, 24]);
  });

  it('has no duplicate dates', () => {
    const keys = AZ_FIXED_HOLIDAYS.map((h) => `${h.month}-${h.day}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
