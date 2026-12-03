import { intlLocaleFor, t, type BusLocale } from './l10n';

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const SERVICE_DAY_BOUNDARY_HOUR = 4;

/** Official Japanese public holidays 2025-2027 (Cabinet Office CSV, matching ServiceCalendar.swift). */
export const PUBLIC_HOLIDAYS: ReadonlySet<string> = new Set([
  '2025-01-01', '2025-01-13', '2025-02-11', '2025-02-23', '2025-02-24',
  '2025-03-20', '2025-04-29', '2025-05-03', '2025-05-04', '2025-05-05',
  '2025-05-06', '2025-07-21', '2025-08-11', '2025-09-15', '2025-09-23',
  '2025-10-13', '2025-11-03', '2025-11-23', '2025-11-24',
  '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20',
  '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06',
  '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23',
  '2026-10-12', '2026-11-03', '2026-11-23',
  '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21',
  '2027-03-22', '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23', '2027-10-11',
  '2027-11-03', '2027-11-23',
]);

export interface JapanDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 1 = Sunday .. 7 = Saturday (matching Foundation Calendar weekday). */
  weekday: number;
}

/** Convert a Date into fixed Asia/Tokyo (UTC+9) calendar components. */
export function getJapanParts(date: Date): JapanDateParts {
  const shifted = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay() + 1,
  };
}

/** Construct a Date from Asia/Tokyo (UTC+9) components. */
export function makeJapanDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - JST_OFFSET_MS);
}

export function addJapanDays(date: Date, days: number): Date {
  const p = getJapanParts(date);
  return makeJapanDate(p.year, p.month, p.day + days, p.hour, p.minute, p.second);
}

export function getDaysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

export function getDayOfYear(date: Date): number {
  const p = getJapanParts(date);
  const start = makeJapanDate(p.year, 1, 1);
  const current = makeJapanDate(p.year, p.month, p.day);
  return Math.round((current.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function isSameJapanDay(a: Date, b: Date): boolean {
  const pa = getJapanParts(a);
  const pb = getJapanParts(b);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

export function isSameJapanMinute(a: Date, b: Date): boolean {
  const pa = getJapanParts(a);
  const pb = getJapanParts(b);
  return (
    pa.year === pb.year &&
    pa.month === pb.month &&
    pa.day === pb.day &&
    pa.hour === pb.hour &&
    pa.minute === pb.minute
  );
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function japanDateKey(date: Date): string {
  const p = getJapanParts(date);
  return `${String(p.year).padStart(4, '0')}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** Reason key if bus service is suspended on that JST calendar day, or null if operating. */
export function suspensionReasonKey(date: Date): 'holiday.weekend' | 'holiday.publicHoliday' | null {
  const p = getJapanParts(date);
  if (p.weekday === 1 || p.weekday === 7) {
    return 'holiday.weekend';
  }
  return PUBLIC_HOLIDAYS.has(japanDateKey(date)) ? 'holiday.publicHoliday' : null;
}

export function suspensionReason(date: Date, locale: BusLocale): string | null {
  const key = suspensionReasonKey(date);
  return key ? t(locale, key) : null;
}

export function isServiceDay(date: Date): boolean {
  return suspensionReasonKey(date) === null;
}

export function parseTimeString(value: string): { hour: number; minute: number } | null {
  const parts = value.split(':');
  if (parts.length !== 2) return null;
  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute };
}

/** Return 04:00 JST of the service day that `date` belongs to. */
export function serviceDayStart(date: Date): Date {
  const p = getJapanParts(date);
  const dayOffset = p.hour >= SERVICE_DAY_BOUNDARY_HOUR ? 0 : -1;
  return makeJapanDate(p.year, p.month, p.day + dayOffset, SERVICE_DAY_BOUNDARY_HOUR, 0, 0);
}

/**
 * Exact Date of `departure` ("H:mm") within the service day `now` belongs to.
 * Late-night trips (0:00..3:59) belong to the next calendar morning of that service day.
 */
export function departureDateForCurrentServiceDay(departure: string, now: Date): Date | null {
  const parsed = parseTimeString(departure);
  if (!parsed) return null;
  const start = serviceDayStart(now);
  const sp = getJapanParts(start);
  const targetOffset = parsed.hour < SERVICE_DAY_BOUNDARY_HOUR ? 1 : 0;
  return makeJapanDate(sp.year, sp.month, sp.day + targetOffset, parsed.hour, parsed.minute, 0);
}

const MAX_DAYS_TO_FIND_SERVICE_DAY = 14;

/** Next actual operating Date for `departure` after `now`, skipping weekends & public holidays. */
export function nextDepartureDate(
  departure: string,
  now: Date,
  serviceDate?: Date,
): Date | null {
  if (serviceDate) {
    const sp = getJapanParts(serviceDate);
    const boundary = makeJapanDate(sp.year, sp.month, sp.day, SERVICE_DAY_BOUNDARY_HOUR, 0, 0);
    const candidate = departureDateForCurrentServiceDay(departure, boundary);
    return candidate && candidate.getTime() > now.getTime() ? candidate : null;
  }
  for (let offset = 0; offset <= MAX_DAYS_TO_FIND_SERVICE_DAY; offset += 1) {
    const reference = addJapanDays(now, offset);
    const candidate = departureDateForCurrentServiceDay(departure, reference);
    if (!candidate || candidate.getTime() <= now.getTime()) continue;
    const sDay = serviceDayStart(candidate);
    if (isServiceDay(sDay)) {
      return candidate;
    }
  }
  return null;
}

/** Calculate target departure & notification Dates; returns null if notification minute already passed. */
export function notificationDate(
  departure: string,
  minutesBefore: number,
  now: Date,
  serviceDate?: Date,
): { departureDate: Date; notificationDate: Date } | null {
  if (minutesBefore < 0) return null;
  const dep = nextDepartureDate(departure, now, serviceDate);
  if (!dep) return null;
  const notif = new Date(dep.getTime() - minutesBefore * 60_000);
  const np = getJapanParts(now);
  const nowWithoutSeconds = makeJapanDate(np.year, np.month, np.day, np.hour, np.minute, 0);
  if (notif.getTime() < nowWithoutSeconds.getTime()) return null;
  return { departureDate: dep, notificationDate: notif };
}

/** Format a JST time like iOS TimeDisplayFormatter (keeping locale short style + clean AM/PM spacing). */
export function formatShortTime(date: Date, locale: BusLocale): string {
  const tag = intlLocaleFor(locale);
  const formatted = new Intl.DateTimeFormat(tag, {
    timeZone: 'Asia/Tokyo',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
  return formatted.replace(/(\d)[\u202f\u00a0]?(AM|PM)$/i, '$1 $2');
}

/** Format notification timestamp matching localized `MdEjmm` template. */
export function formatNotificationDate(date: Date, locale: BusLocale): string {
  const tag = intlLocaleFor(locale);
  return new Intl.DateTimeFormat(tag, {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/** Format Live Activity / Widget countdown matching BusRemainingTimeFormatter. */
export function formatRemainingTime(departureDate: Date, now: Date, locale: BusLocale): string {
  const remainingSeconds = (departureDate.getTime() - now.getTime()) / 1000;
  if (remainingSeconds <= 0) return t(locale, 'remaining.departed');
  if (remainingSeconds < 60) return t(locale, 'remaining.lessThanMinute');
  const totalMinutes = Math.floor(remainingSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return t(locale, 'remaining.minutes', minutes);
  return minutes === 0
    ? t(locale, 'remaining.hours', hours)
    : t(locale, 'remaining.hoursMinutes', hours, minutes);
}
