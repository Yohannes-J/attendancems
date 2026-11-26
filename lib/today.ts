/**
 * Single source of truth for "today" — computed on the SERVER in the
 * institution's timezone so every device (mobile / desktop) sees the same
 * date, regardless of the device's own clock or timezone setting.
 *
 * Override with the APP_TIMEZONE environment variable if needed.
 */
export const APP_TIMEZONE = process.env.APP_TIMEZONE || "Africa/Addis_Ababa";

export interface TodayParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function getServerToday(): TodayParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());

  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  return { year: get("year"), month: get("month"), day: get("day") };
}

/**
 * Number of whole days from `d` to `today` (negative when d is in the future),
 * using calendar dates only — same math the client grid uses.
 */
export function diffInDaysFromToday(
  d: { year: number; month: number; day: number },
  today: TodayParts = getServerToday()
): number {
  const a = Date.UTC(d.year, d.month - 1, d.day);
  const b = Date.UTC(today.year, today.month - 1, today.day);
  return Math.round((b - a) / 86400000);
}
