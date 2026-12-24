import { RESPONSE_DAYS } from "./business"
import { amountDue, status, type State } from "./engine"
import { DAY, addDays, at, daysFrom, todayKey } from "./time"

/** Every number on the dashboard is computed here, from the event log, with its formula shown beside it. */

export const BUCKETS = [
  { id: "current", label: "Not yet due", test: (d: number) => d <= 0 },
  { id: "1-30", label: "1–30 days late", test: (d: number) => d >= 1 && d <= 30 },
  { id: "31-60", label: "31–60 days late", test: (d: number) => d >= 31 && d <= 60 },
  { id: "61-90", label: "61–90 days late", test: (d: number) => d >= 61 && d <= 90 },
  { id: "90+", label: "Over 90 days late", test: (d: number) => d > 90 },
] as const

const known = (s: State, invoiceId: string, t: number) => (s.addedAt.get(invoiceId) ?? Infinity) <= t

/** Aged debt as it stood at moment `t`: what was owed, grouped by how late it was. */
export function aged(s: State, t: number) {
  const today = todayKey(t)
  const rows = BUCKETS.map((b) => ({ id: b.id, label: b.label, amount: 0, count: 0 }))
  for (const inv of s.invoices.values()) {
    if (!known(s, inv.id, t)) continue
    const due = amountDue(s, inv.id, t)
    if (!due) continue
    const i = BUCKETS.findIndex((b) => b.test(daysFrom(inv.due, today)))
    rows[i].amount += due; rows[i].count++
  }
  return { rows, total: rows.reduce((a, r) => a + r.amount, 0), overdue: rows.slice(1).reduce((a, r) => a + r.amount, 0) }
}

export const DSO_DAYS = 30
/** Days sales outstanding at `t`: money owed ÷ invoiced in the last 30 days × 30. Thirty days, because Billhook only knows every invoice from the day it was switched on. */
export function dso(s: State, t: number) {
  const today = todayKey(t), from = addDays(today, -DSO_DAYS)
  let sales = 0
  for (const inv of s.invoices.values()) if (daysFrom(from, inv.issued) > 0 && daysFrom(inv.issued, today) >= 0) sales += inv.total
  const owed = aged(s, t).total
  return { owed, sales, days: sales ? (owed / sales) * DSO_DAYS : 0 }
}

/** Cash in, week by week (Monday to Sunday), for the `weeks` weeks up to `t`. */
export function weekly(s: State, t: number, weeks = 8) {
  const today = todayKey(t)
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(today, -dow)
  const out = Array.from({ length: weeks }, (_, i) => {
    const start = addDays(monday, -7 * (weeks - 1 - i))
    return { start, from: at(start, 0), to: at(addDays(start, 7), 0), cash: 0, viaLink: 0, reminders: 0 }
  })
  for (const p of s.payments) { const w = out.find((x) => p.at >= x.from && p.at < x.to && p.at <= t); if (w) { w.cash += p.amount; if (p.token) w.viaLink += p.amount } }
  for (const r of s.sent) { const w = out.find((x) => r.at >= x.from && r.at < x.to && r.at <= t); if (w) w.reminders++ }
  return out
}

/** A payment counts as "after a reminder" when it lands within 7 days of one for the same invoice. */
export function afterReminder(s: State, from: number, to: number) {
  let viaLink = 0, within = 0, total = 0
  for (const p of s.payments) {
    if (p.at < from || p.at > to) continue
    total += p.amount
    if (p.token) viaLink += p.amount
    const r = (s.sentOf.get(p.invoiceId) ?? []).filter((x) => x.at <= p.at).at(-1)
    if (r && p.at - r.at <= RESPONSE_DAYS * DAY) within += p.amount
  }
  return { total, viaLink, within }
}

/** Invoices paid in full between `from` and `to`: how long they took, against their due dates. */
export function timeToPay(s: State, from: number, to: number) {
  const late: number[] = [], toPay: number[] = []
  for (const inv of s.invoices.values()) {
    if (amountDue(s, inv.id, to) > 0) continue
    const last = Math.max(...(s.paymentsOf.get(inv.id) ?? []).map((p) => p.at), ...(s.creditsOf.get(inv.id) ?? []).map((c) => c.at))
    if (!Number.isFinite(last) || last < from || last > to) continue
    const k = todayKey(last)
    late.push(daysFrom(inv.due, k)); toPay.push(daysFrom(inv.issued, k))
  }
  const median = (xs: number[]) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }
  return { count: late.length, medianLate: median(late), medianToPay: median(toPay), onTime: late.filter((d) => d <= 0).length }
}

export function pauses(s: State, t: number) {
  const all = [...s.pauses.values()].filter((p) => p.at <= t)
  const promises = all.filter((p) => p.kind === "promise")
  return {
    openDisputes: all.filter((p) => p.kind === "dispute" && (!p.endedAt || p.endedAt > t)),
    disputes: all.filter((p) => p.kind === "dispute").length,
    promisesMade: promises.length,
    promisesKept: promises.filter((p) => p.endReason === "paid" && p.endedAt! <= t).length,
    promisesBroken: promises.filter((p) => p.endReason === "promise_lapsed" && p.endedAt! <= t).length,
    promisesPending: promises.filter((p) => !p.endedAt || p.endedAt > t).length,
    holds: all.filter((p) => p.kind === "hold" && (!p.endedAt || p.endedAt > t)),
  }
}

/** The ladder has run out and it's still unpaid a week later: time for a phone call, not another email. */
export function needsCall(s: State, now: number) {
  return [...s.invoices.values()].filter((inv) => status(s, inv.id, now) === "finished" && now - (s.sentOf.get(inv.id)?.at(-1)?.at ?? now) >= 7 * DAY)
}

export const pct = (x: number) => `${Math.round(x * 100)}%`
