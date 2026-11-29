import type { TFunction } from "i18next";

/**
 * Working time as people read it.
 *
 * Attendance stores hours as a float. Printed raw, that came out as "0.01h" for
 * someone who clocked out a minute after clocking in, and as a long decimal for
 * an ordinary day — nobody reads a timesheet in hundredths of an hour.
 */
export function splitHours(hours: number | null | undefined): { h: number; m: number } | null {
  if (hours == null || !Number.isFinite(hours) || hours < 0) return null;
  const totalMinutes = Math.round(hours * 60);
  return { h: Math.floor(totalMinutes / 60), m: totalMinutes % 60 };
}

/** "45 min", "8h", "7h 32m", or the Azerbaijani equivalents. */
export function formatHours(hours: number | null | undefined, t: TFunction): string | null {
  const parts = splitHours(hours);
  if (!parts) return null;
  if (parts.h === 0) return String(t("duration.minutes", { m: parts.m }));
  if (parts.m === 0) return String(t("duration.hours", { h: parts.h }));
  return String(t("duration.hoursMinutes", { h: parts.h, m: parts.m }));
}
