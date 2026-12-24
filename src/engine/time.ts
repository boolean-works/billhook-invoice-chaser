/**
 * Wall-clock time in Europe/London (the business's timezone), plus calendar dates as "YYYY-MM-DD" keys.
 * Invoice dates are calendar dates, never instants, so a due date can't slip a day across a clock change.
 * Offsets come from Intl and are cached by minute.
 */
export const TZ = "Europe/London"

export interface Local { y: number; m: number; d: number; h: number; min: number; dow: number }

const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short" })
const localCache = new Map<number, Local>()
const instantCache = new Map<number, number>()

export function toLocal(date: Date | number): Local {
  const minute = Math.floor(+date / 60_000)
  const hit = localCache.get(minute)
  if (hit) return { ...hit }
  const p = Object.fromEntries(fmt.formatToParts(new Date(minute * 60_000)).map((x) => [x.type, x.value]))
  const l = { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, dow: DOW[p.weekday] }
  if (localCache.size > 80_000) localCache.clear()
  localCache.set(minute, l)
  return { ...l }
}

function offsetMs(t: number) {
  const l = toLocal(t)
  return Date.UTC(l.y, l.m - 1, l.d, l.h, l.min) - Math.floor(t / 60_000) * 60_000
}

/** London wall-clock time → instant. */
export function fromLocal(y: number, m: number, d: number, h = 0, min = 0): number {
  const guess = Date.UTC(y, m - 1, d, h, min)
  const hit = instantCache.get(guess)
  if (hit !== undefined) return hit
  let t = guess - offsetMs(guess)
  const again = guess - offsetMs(t)
  if (again !== t) t = again
  if (instantCache.size > 80_000) instantCache.clear()
  instantCache.set(guess, t)
  return t
}

export const HOUR = 3_600_000
export const MIN = 60_000
export const DAY = 86_400_000

/* ---------------------------------------------------------------- calendar dates */

const pad = (n: number) => String(n).padStart(2, "0")
export const keyOf = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}` }
export const parseKey = (k: string) => { const [y, m, d] = k.split("-").map(Number); return { y, m, d } }
/** Days since 1970-01-01 for a calendar date: differences are exact whole days. */
export const dayNo = (k: string) => { const { y, m, d } = parseKey(k); return Date.UTC(y, m - 1, d) / DAY }
export const fromDayNo = (n: number) => { const t = new Date(n * DAY); return keyOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) }
export const addDays = (k: string, n: number) => fromDayNo(dayNo(k) + n)
export const daysFrom = (a: string, b: string) => dayNo(b) - dayNo(a)
/** The London calendar date of an instant. */
export const todayKey = (t: number) => { const l = toLocal(t); return keyOf(l.y, l.m, l.d) }
export const weekday = (k: string) => new Date(dayNo(k) * DAY).getUTCDay()
export const isValidKey = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && keyOf(...(Object.values(parseKey(k)) as [number, number, number])) === k
export const at = (k: string, h: number, min = 0) => { const { y, m, d } = parseKey(k); return fromLocal(y, m, d, h, min) }

/* ---------------------------------------------------------------- labels (UK style) */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

export function timeLabel(t: number) { const l = toLocal(t); return `${pad(l.h)}:${pad(l.min)}` }
/** "1 Mar 2027" */
export const dateLabel = (k: string) => { const { y, m, d } = parseKey(k); return `${d} ${MONTHS[m - 1]} ${y}` }
/** "1 March 2027" */
export const longDate = (k: string) => { const { y, m, d } = parseKey(k); return `${d} ${LONG_MONTHS[m - 1]} ${y}` }
/** "Mon 1 Mar" */
export const shortDay = (k: string) => { const { m, d } = parseKey(k); return `${DAYS[weekday(k)]} ${d} ${MONTHS[m - 1]}` }
/** "Mon 1 Mar, 10:00" */
export const whenLabel = (t: number) => `${shortDay(todayKey(t))}, ${timeLabel(t)}`
/** "1 Mar 2027, 10:00" */
export const stampLabel = (t: number) => `${dateLabel(todayKey(t))}, ${timeLabel(t)}`
