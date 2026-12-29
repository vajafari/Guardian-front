/**
 * Dates and times across the app.
 *
 * Calendars: the UI language picks the calendar — fa → Solar Hijri (persian), ar → Umm al-Qura (islamic-umalqura),
 * anything else → Gregorian. The backend only knows Gregorian, so every value kept in state or sent to the API is
 * Gregorian ISO; the calendar is applied only when a value is shown or typed. Conversions use the browser's Intl
 * calendars, no extra library.
 *
 * Value shapes used in the UI state (same as the native inputs they replace):
 * - calendar date: "yyyy-MM-dd" — a day with no time zone (DateOnly / DateOnlyColumn fields, date filters);
 * - local date-time: "yyyy-MM-ddTHH:mm" — wall time in the browser's time zone.
 *
 * API values: the database keeps instants in UTC. An API value with `Z` or an offset is an instant and is shown in the
 * browser's time zone. A value with a time but no zone is the server's local wall time (VITE_SERVER_TIME_ZONE, default
 * Asia/Tehran) — that is what the backend returns until it switches to UTC. A value with no time is a calendar date
 * and is never shifted. Instants are sent back as UTC (`Z`) when VITE_API_ACCEPTS_UTC is "true", otherwise as the
 * server's wall time without a zone, which the current backend reads as local time.
 */

export type CalendarSystem = 'persian' | 'islamic-umalqura' | 'gregory';

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const DAY_MS = 86_400_000;
const env = import.meta.env as Partial<ImportMetaEnv> | undefined;
export const SERVER_TIME_ZONE = env?.VITE_SERVER_TIME_ZONE || 'Asia/Tehran';
const SEND_UTC = env?.VITE_API_ACCEPTS_UTC === 'true';

// ---------------------------------------------------------------- language → calendar

export function calendarOf(language: string | undefined): CalendarSystem {
  const base = (language ?? '').toLowerCase().split('-')[0];
  if (base === 'fa') return 'persian';
  if (base === 'ar') return 'islamic-umalqura';
  return 'gregory';
}

/** First day of the week (0 = Sunday … 6 = Saturday): the week starts on Saturday in fa and ar. */
export function weekStartOf(language: string | undefined): number {
  return calendarOf(language) === 'gregory' ? 0 : 6;
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A number in the language's digits (the same Intl defaults GridView uses for numbers), zero-padded. */
export function formatDigits(value: number, language: string | undefined, minDigits = 1): string {
  const key = `${language}|${minDigits}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(language || undefined, { useGrouping: false, minimumIntegerDigits: minDigits });
    numberFormats.set(key, format);
  }
  return format.format(value);
}

/** Persian (۰-۹) and Arabic-Indic (٠-٩) digits → ASCII digits. */
export function normalizeDigits(text: string): string {
  return text.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

// ---------------------------------------------------------------- Gregorian day numbers (days since 1970-01-01)

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

function gregorianToDayNumber(year: number, month: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.round(date.getTime() / DAY_MS);
}

function dayNumberToGregorian(dayNumber: number): CalendarDate {
  const date = new Date(dayNumber * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isoToDayNumber(iso: string): number | null {
  const match = ISO_DATE.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const dayNumber = gregorianToDayNumber(year, month, day);
  const check = dayNumberToGregorian(dayNumber);
  return check.year === year && check.month === month && check.day === day ? dayNumber : null;
}

export function dayNumberToIso(dayNumber: number): string {
  const { year, month, day } = dayNumberToGregorian(dayNumber);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOfDayNumber(dayNumber: number): number {
  return (((dayNumber + 4) % 7) + 7) % 7;
}

/** Today's date in the browser's time zone (unlike `new Date().toISOString().slice(0, 10)`, which is the UTC date). */
export function todayIsoDate(): string {
  return dateToLocalIsoDate(new Date());
}

export function dateToLocalIsoDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// ---------------------------------------------------------------- calendar conversion

const partsFormats = new Map<CalendarSystem, Intl.DateTimeFormat>();

function dayNumberToCalendar(dayNumber: number, calendar: CalendarSystem): CalendarDate {
  if (calendar === 'gregory') return dayNumberToGregorian(dayNumber);
  let format = partsFormats.get(calendar);
  if (!format) {
    format = new Intl.DateTimeFormat(`en-US-u-ca-${calendar}-nu-latn`, {
      timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric',
    });
    partsFormats.set(calendar, format);
  }
  const parts = format.formatToParts(new Date(dayNumber * DAY_MS));
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value('year'), month: value('month'), day: value('day') };
}

export function isoToCalendar(iso: string, calendar: CalendarSystem): CalendarDate | null {
  const dayNumber = isoToDayNumber(iso);
  return dayNumber === null ? null : dayNumberToCalendar(dayNumber, calendar);
}

const monthStarts = new Map<string, number | null>();

/** Day number of the first day of a calendar month (found by stepping from an estimate; cached). */
function calendarMonthStart(year: number, month: number, calendar: CalendarSystem): number | null {
  if (calendar === 'gregory') return gregorianToDayNumber(year, month, 1);
  const key = `${calendar}|${year}|${month}`;
  if (monthStarts.has(key)) return monthStarts.get(key) ?? null;
  const yearLength = calendar === 'persian' ? 365.2422 : 354.3667;
  const monthLength = yearLength / 12;
  // Persian 1349/01/01 = 1970-03-21 (day 79); Islamic 1/01/01 ≈ 622-07-16.
  let estimate = calendar === 'persian'
    ? Math.round(79 + (year - 1349) * yearLength + (month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30))
    : Math.round(gregorianToDayNumber(622, 7, 16) + (year - 1) * yearLength + (month - 1) * monthLength);
  let result: number | null = null;
  for (let step = 0; step < 40; step += 1) {
    const found = dayNumberToCalendar(estimate, calendar);
    if (found.year === year && found.month === month && found.day === 1) {
      result = estimate;
      break;
    }
    const sameMonth = found.year === year && found.month === month;
    const difference = sameMonth
      ? 1 - found.day
      : Math.round((year - found.year) * yearLength + (month - found.month) * monthLength + (1 - found.day));
    const later = found.year !== year ? year > found.year : month > found.month;
    estimate += difference !== 0 ? difference : (later ? 1 : -1);
  }
  monthStarts.set(key, result);
  return result;
}

export function daysInCalendarMonth(year: number, month: number, calendar: CalendarSystem): number {
  const start = calendarMonthStart(year, month, calendar);
  const next = month === 12 ? calendarMonthStart(year + 1, 1, calendar) : calendarMonthStart(year, month + 1, calendar);
  return start === null || next === null ? 0 : next - start;
}

/** Calendar date → day number, or null when the date does not exist in that calendar. */
export function calendarToDayNumber(date: CalendarDate, calendar: CalendarSystem): number | null {
  const { year, month, day } = date;
  if (![year, month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInCalendarMonth(year, month, calendar)) return null;
  const start = calendarMonthStart(year, month, calendar);
  return start === null ? null : start + day - 1;
}

export function calendarToIso(date: CalendarDate, calendar: CalendarSystem): string | null {
  const dayNumber = calendarToDayNumber(date, calendar);
  return dayNumber === null ? null : dayNumberToIso(dayNumber);
}

// ---------------------------------------------------------------- names

const monthNameCache = new Map<string, string[]>();

/** The 12 month names of the language's calendar. */
export function monthNames(language: string | undefined): string[] {
  const calendar = calendarOf(language);
  const key = `${language}|${calendar}`;
  const cached = monthNameCache.get(key);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat(`${language || 'en'}-u-ca-${calendar}`, { timeZone: 'UTC', month: 'long' });
  const year = calendar === 'persian' ? 1400 : calendar === 'islamic-umalqura' ? 1445 : 2024;
  const names = Array.from({ length: 12 }, (_, index) => {
    const dayNumber = calendarMonthStart(year, index + 1, calendar) ?? 0;
    return format.format(new Date((dayNumber + 14) * DAY_MS));
  });
  monthNameCache.set(key, names);
  return names;
}

/** Weekday names starting at the language's first day of the week: `short` for column headers, `long` for labels. */
export function weekdayNames(language: string | undefined): { short: string; long: string }[] {
  const start = weekStartOf(language);
  const narrow = new Intl.DateTimeFormat(language || undefined, { timeZone: 'UTC', weekday: 'narrow' });
  const long = new Intl.DateTimeFormat(language || undefined, { timeZone: 'UTC', weekday: 'long' });
  return Array.from({ length: 7 }, (_, index) => {
    // 1970-01-04 (day 3) is a Sunday.
    const date = new Date((3 + ((start + index) % 7)) * DAY_MS);
    return { short: narrow.format(date), long: long.format(date) };
  });
}

// ---------------------------------------------------------------- time zones

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

interface WallTime extends CalendarDate {
  hour: number;
  minute: number;
  second: number;
}

function wallTimeIn(date: Date, timeZone: string): WallTime {
  let format = zoneFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    zoneFormats.set(timeZone, format);
  }
  const parts = format.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: value('year'), month: value('month'), day: value('day'),
    hour: value('hour'), minute: value('minute'), second: value('second'),
  };
}

/** Wall time in a named time zone → instant. */
function zonedWallTimeToDate(wall: WallTime, milliseconds: number, timeZone: string): Date {
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second, milliseconds);
  const offsetAt = (time: number) => {
    const seen = wallTimeIn(new Date(time), timeZone);
    return Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute, seen.second)
      - (time - (((time % 1000) + 1000) % 1000));
  };
  const firstOffset = offsetAt(asUtc);
  const secondOffset = offsetAt(asUtc - firstOffset);
  return new Date(asUtc - secondOffset);
}

const API_VALUE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

type ApiValue = { kind: 'date'; iso: string } | { kind: 'instant'; date: Date; zoned: boolean };

/** Reads an API date value: a calendar date, or an instant (`Z`/offset honoured; no zone = server wall time). */
export function parseApiValue(value: string | null | undefined): ApiValue | null {
  const match = value ? API_VALUE.exec(value.trim()) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  if (isoToDayNumber(iso) === null) return null;
  if (match[4] === undefined) return { kind: 'date', iso };
  const wall: WallTime = { year, month, day, hour: Number(match[4]), minute: Number(match[5]), second: Number(match[6] ?? 0) };
  const milliseconds = match[7] ? Math.floor(Number(`0.${match[7]}`) * 1000) : 0;
  const zone = match[8];
  if (!zone) return { kind: 'instant', date: zonedWallTimeToDate(wall, milliseconds, SERVER_TIME_ZONE), zoned: false };
  const asUtc = Date.UTC(year, month - 1, day, wall.hour, wall.minute, wall.second, milliseconds);
  if (zone.toUpperCase() === 'Z') return { kind: 'instant', date: new Date(asUtc), zoned: true };
  const sign = zone.startsWith('-') ? -1 : 1;
  const digits = zone.slice(1).replace(':', '');
  const offsetMinutes = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4)));
  return { kind: 'instant', date: new Date(asUtc - offsetMinutes * 60_000), zoned: true };
}

/**
 * The calendar day of an API value as "yyyy-MM-dd" ('' when empty or unreadable). A value with a zone is an instant
 * and gives its day in the browser's time zone; a value without a zone keeps the day written in it, so a date stored
 * at midnight never moves to the day before.
 */
export function apiValueToIsoDate(value: string | null | undefined): string {
  const parsed = parseApiValue(value);
  if (!parsed) return '';
  if (parsed.kind === 'date') return parsed.iso;
  return parsed.zoned ? dateToLocalIsoDate(parsed.date) : (value ?? '').trim().slice(0, 10);
}

export function dateToLocalDateTime(date: Date): string {
  return `${dateToLocalIsoDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** An API instant as local "yyyy-MM-ddTHH:mm" (the value of a DateTimeInput); '' when empty. */
export function apiValueToLocalDateTime(value: string | null | undefined): string {
  const parsed = parseApiValue(value);
  if (!parsed) return '';
  return parsed.kind === 'date' ? `${parsed.iso}T00:00` : dateToLocalDateTime(parsed.date);
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function localDateTimeToDate(value: string): Date | null {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match || isoToDayNumber(`${match[1]}-${match[2]}-${match[3]}`) === null) return null;
  const [hour, minute, second] = [Number(match[4]), Number(match[5]), Number(match[6] ?? 0)];
  if (hour > 23 || minute > 59 || second > 59) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour, minute, second);
}

/** An instant in the form the API takes: UTC with `Z`, or the server's wall time while the backend expects that. */
export function toApiInstant(date: Date): string {
  if (SEND_UTC) return date.toISOString();
  const wall = wallTimeIn(date, SERVER_TIME_ZONE);
  return `${pad(wall.year, 4)}-${pad(wall.month)}-${pad(wall.day)}T${pad(wall.hour)}:${pad(wall.minute)}:${pad(wall.second)}`;
}

/** Local "yyyy-MM-ddTHH:mm" (plus `addMinutes`) → API instant ('' when empty or invalid). */
export function localDateTimeToApi(value: string, addMinutes = 0): string {
  const date = value ? localDateTimeToDate(value) : null;
  return date ? toApiInstant(new Date(date.getTime() + addMinutes * 60_000)) : '';
}

/** Start of a local calendar day, as an API instant (for filtering an instant column by day). */
export function localDayStartToApi(iso: string, addDays = 0): string {
  const dayNumber = isoToDayNumber(iso);
  if (dayNumber === null) return '';
  const { year, month, day } = dayNumberToGregorian(dayNumber + addDays);
  return toApiInstant(new Date(year, month - 1, day));
}

// ---------------------------------------------------------------- display and typing

/** "yyyy/MM/dd" in the language's calendar and digits; '' for an invalid date. */
export function formatIsoDate(iso: string, language: string | undefined): string {
  const date = isoToCalendar(iso, calendarOf(language));
  if (!date) return '';
  return [formatDigits(date.year, language, 4), formatDigits(date.month, language, 2), formatDigits(date.day, language, 2)]
    .join('/');
}

function formatClock(hour: number, minute: number, language: string | undefined): string {
  return `${formatDigits(hour, language, 2)}:${formatDigits(minute, language, 2)}`;
}

/** The local time of a moment with its seconds ("HH:mm:ss"), for the live pages. */
export function formatTimeWithSeconds(date: Date, language: string | undefined): string {
  return `${formatClock(date.getHours(), date.getMinutes(), language)}:${formatDigits(date.getSeconds(), language, 2)}`;
}

/** Local "yyyy-MM-ddTHH:mm" → "yyyy/MM/dd HH:mm" in the language's calendar. */
export function formatLocalDateTime(value: string, language: string | undefined): string {
  const date = localDateTimeToDate(value);
  if (!date) return '';
  return `${formatIsoDate(dateToLocalIsoDate(date), language)} ${formatClock(date.getHours(), date.getMinutes(), language)}`;
}

/** An API value shown as a date in the language's calendar ('' when empty). */
export function formatApiDate(value: string | null | undefined, language: string | undefined): string {
  const iso = apiValueToIsoDate(value);
  return iso ? formatIsoDate(iso, language) : '';
}

/** An API value shown as date and local time; a value with no time is shown as a date only. */
export function formatApiDateTime(value: string | null | undefined, language: string | undefined): string {
  const parsed = parseApiValue(value);
  if (!parsed) return '';
  if (parsed.kind === 'date') return formatIsoDate(parsed.iso, language);
  return formatLocalDateTime(dateToLocalDateTime(parsed.date), language);
}

/**
 * Display text that must keep its left-to-right order inside right-to-left text, such as "date time": wrapped in a
 * left-to-right isolate, so a Persian or Arabic page shows the date first (on the left) and then the time. For display
 * only: keep it out of input values and exported data.
 */
export function isolateLtr(text: string): string {
  return text ? `\u2066${text}\u2069` : text;
}

/** The local time ("HH:mm", language digits) of an API instant; '' for an empty value or a plain date. */
export function formatApiTime(value: string | null | undefined, language: string | undefined): string {
  const parsed = parseApiValue(value);
  if (!parsed || parsed.kind === 'date') return '';
  return formatClock(parsed.date.getHours(), parsed.date.getMinutes(), language);
}

/** Typed "yyyy/MM/dd" (any digits; / - . or space between) in the language's calendar → "yyyy-MM-dd", or null. */
export function parseTypedDate(text: string, language: string | undefined): string | null {
  const pieces = normalizeDigits(text).trim().split(/[/\-.\s]+/).filter(Boolean);
  if (pieces.length !== 3 || !pieces.every((piece) => /^\d+$/.test(piece)) || pieces[0].length < 3) return null;
  const [year, month, day] = pieces.map(Number);
  return calendarToIso({ year, month, day }, calendarOf(language));
}

/** Typed "yyyy/MM/dd HH:mm" → local "yyyy-MM-ddTHH:mm", or null. A missing time means 00:00. */
export function parseTypedDateTime(text: string, language: string | undefined): string | null {
  const match = /^(.*?)(?:[\sT،,]+(\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/.exec(normalizeDigits(text).trim());
  if (!match) return null;
  const iso = parseTypedDate(match[1], language);
  if (!iso) return null;
  const [hour, minute] = [Number(match[2] ?? 0), Number(match[3] ?? 0)];
  if (hour > 23 || minute > 59) return null;
  return `${iso}T${pad(hour)}:${pad(minute)}`;
}
