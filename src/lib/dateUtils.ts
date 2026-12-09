import { DayOfWeek } from "@/types/domain";

export const DAYS_OF_WEEK: DayOfWeek[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/**
 * Formats a Date object into strict local YYYY-MM-DD without UTC timezone shifts.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD local date string into a local Date at noon (avoids DST edge jumps).
 */
export function parseLocalDateString(dateStr: string): Date {
  const clean = dateStr.split("T")[0];
  const [y, m, d] = clean.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Gets the DayOfWeek name for a given local Date or YYYY-MM-DD string.
 */
export function getLocalDayOfWeek(dateInput: Date | string = new Date()): DayOfWeek {
  const d = typeof dateInput === "string" ? parseLocalDateString(dateInput) : dateInput;
  const map: DayOfWeek[] = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  return map[d.getDay()];
}

export function formatReadableDate(dateStr: string): string {
  const d = parseLocalDateString(dateStr);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDateString(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function getLocalMonthMatrix(year: number, monthIndex0: number): Array<{
  dateStr: string | null;
  dayNumber: number | null;
}> {
  const firstDay = new Date(year, monthIndex0, 1, 12, 0, 0);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0, 12, 0, 0).getDate();
  // Monday-first grid (0 = Monday ... 6 = Sunday)
  const jsDay = firstDay.getDay();
  const leadingEmpty = jsDay === 0 ? 6 : jsDay - 1;

  const cells: Array<{ dateStr: string | null; dayNumber: number | null }> = [];
  for (let i = 0; i < leadingEmpty; i++) {
    cells.push({ dateStr: null, dayNumber: null });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const mm = String(monthIndex0 + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    cells.push({
      dateStr: `${year}-${mm}-${dd}`,
      dayNumber: day,
    });
  }
  return cells;
}

export function addDaysToLocalDate(dateStr: string, deltaDays: number): string {
  const d = parseLocalDateString(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateString(d);
}

export function getStartDateForRange(
  range: "1M" | "3M" | "6M" | "1Y" | "ALL",
  referenceDate: string = toLocalDateString()
): string | null {
  if (range === "ALL") return null;
  const d = parseLocalDateString(referenceDate);
  if (range === "1M") d.setMonth(d.getMonth() - 1);
  if (range === "3M") d.setMonth(d.getMonth() - 3);
  if (range === "6M") d.setMonth(d.getMonth() - 6);
  if (range === "1Y") d.setFullYear(d.getFullYear() - 1);
  return toLocalDateString(d);
}
