// Timezone-aware date helpers. Calendar days are represented as "YYYY-MM-DD" strings
// in the user's timezone; instants are JS Dates (UTC).

export type DateStr = string;

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string) {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    dtfCache.set(tz, f);
  }
  return f;
}

function zonedParts(date: Date, tz: string) {
  const parts = partsFormatter(tz).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute"), s: get("second") };
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date of an instant in a timezone. */
export function toLocalDate(date: Date, tz: string): DateStr {
  const p = zonedParts(date, tz);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** Local wall-clock time "HH:mm" of an instant in a timezone. */
export function toLocalTime(date: Date, tz: string): string {
  const p = zonedParts(date, tz);
  return `${pad(p.h)}:${pad(p.mi)}`;
}

export function todayIn(tz: string, now: Date = new Date()): DateStr {
  return toLocalDate(now, tz);
}

/** Offset (minutes) of the timezone from UTC at the given instant. */
export function tzOffsetMinutes(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Converts a wall-clock date+time in a timezone to a UTC instant. */
export function zonedToUtc(date: DateStr, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = (time || "12:00").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let offset = tzOffsetMinutes(new Date(guess), tz);
  let result = guess - offset * 60000;
  const offset2 = tzOffsetMinutes(new Date(result), tz);
  if (offset2 !== offset) {
    offset = offset2;
    result = guess - offset * 60000;
  }
  return new Date(result);
}

function parse(date: DateStr) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fmt(d: Date): DateStr {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isDateStr(s: unknown): s is DateStr {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fmt(parse(s)) === s;
}

export function addDays(date: DateStr, n: number): DateStr {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

export function addMonths(date: DateStr, n: number): DateStr {
  const d = parse(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return fmt(d);
}

export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((parse(a).getTime() - parse(b).getTime()) / 86400000);
}

/** 0 = Sunday … 6 = Saturday */
export function dayOfWeek(date: DateStr): number {
  return parse(date).getUTCDay();
}

export function startOfWeek(date: DateStr, weekStartsOn = 1): DateStr {
  const dow = dayOfWeek(date);
  const delta = (dow - weekStartsOn + 7) % 7;
  return addDays(date, -delta);
}

export function startOfMonth(date: DateStr): DateStr {
  return date.slice(0, 8) + "01";
}

export function endOfMonth(date: DateStr): DateStr {
  const d = parse(startOfMonth(date));
  return fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

export function eachDay(from: DateStr, to: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function minDate(a: DateStr, b: DateStr) {
  return a < b ? a : b;
}
export function maxDate(a: DateStr, b: DateStr) {
  return a > b ? a : b;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const WEEKDAY_SHORT = DAYS;
export const MONTH_NAMES = MONTHS_LONG;

/** "Mon, 8 Dec" */
export function formatDay(date: DateStr, opts: { weekday?: boolean; year?: boolean; long?: boolean } = {}) {
  const d = parse(date);
  const wd = opts.weekday === false ? "" : `${(opts.long ? DAYS_LONG : DAYS)[d.getUTCDay()]}, `;
  const yr = opts.year ? ` ${d.getUTCFullYear()}` : "";
  return `${wd}${d.getUTCDate()} ${(opts.long ? MONTHS_LONG : MONTHS)[d.getUTCMonth()]}${yr}`;
}

export function formatMonth(date: DateStr) {
  const d = parse(date);
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function shortDay(date: DateStr) {
  const d = parse(date);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "08:30 AM" */
export function formatClock(date: Date, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: true }).format(date);
}

export function formatDuration(min: number | null | undefined) {
  if (!min) return "0m";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m}m`;
  if (!m) return `${h}h`;
  return `${h}h ${m}m`;
}

export function relativeDayLabel(date: DateStr, today: DateStr) {
  const diff = diffDays(date, today);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1) return "Tomorrow";
  return formatDay(date, { year: date.slice(0, 4) !== today.slice(0, 4) });
}

export function greetingFor(date: Date, tz: string) {
  const h = zonedParts(date, tz).h;
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
