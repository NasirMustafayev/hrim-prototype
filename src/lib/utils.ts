import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Helper function to get weekday number in ISO 8601 format (1=Monday, 7=Sunday)
 */
export function getWeekday(date: Date): number {
  const day = date.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
  return day === 0 ? 7 : day; // Convert to ISO 8601: 1=Monday, 7=Sunday
}

/**
 * Creates a function to disable non-working days in calendar components
 * @param workingDays Array of working days in ISO 8601 format (1=Monday, 7=Sunday)
 * @returns Function that returns true if a date should be disabled (non-working day)
 */
export function createDisableNonWorkingDays(workingDays: number[]): (date: Date) => boolean {
  const workingDaysSet = new Set(workingDays);
  return (date: Date) => {
    const weekday = getWeekday(date);
    return !workingDaysSet.has(weekday);
  };
}

/**
 * Checks if a date is a working day
 * @param date The date to check
 * @param workingDays Array of working days in ISO 8601 format (1=Monday, 7=Sunday)
 * @returns True if the date is a working day
 */
export function isWorkingDay(date: Date, workingDays: number[]): boolean {
  const weekday = getWeekday(date);
  return workingDays.includes(weekday);
}
