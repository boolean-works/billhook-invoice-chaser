import { DEMO_START, HISTORY_START } from "./business"
import { CUSTOMERS, JOBS, type Archetype, type SampleCustomer } from "./corpus"
import { advance, amountDue, commit, empty, importBatch, isWorkingDay, pay, receiveReply, release, resolveDispute, RuleError, type Ids, type State } from "./engine"
import { addDays, at, daysFrom, todayKey, weekday } from "./time"
import type { Customer, Ev, Invoice, StepId } from "./types"

/**
 * The sample history: eight weeks of the business using Billhook, from switching it on (Tue 5 Jan 2027) to the
 * morning the demo opens (Mon 1 Mar 2027). Invoices, payments and replies come from scripted customers making seeded
 * random choices at the rates below. Everything else (which reminder goes when, what gets paused, what's owed) is the
 * real engine working on those events. Same seed, same history, every time.
 */

export const RATES = {
  /** Chance a customer pays within a few days of a reminder, by habit. Firm reminders add 15 points, early ones take 20 off. */
  respond: { prompt: 0.7, steady: 0.45, slow: 0.2, disputer: 0.35, promiser: 0.3, story: 0 } as Record<Archetype, number>,
  /** Share of reminder-prompted payments made through the pay link rather than by bank transfer. */
  viaLink: 0.6,
  /** Chance a customer who doesn't pay replies with a promise instead. */
  promise: { prompt: 0.05, steady: 0.12, slow: 0.12, disputer: 0.08, promiser: 0.45, story: 0 } as Record<Archetype, number>,
  /** Share of promises that are kept. */
  keep: 0.7,
  /** Chance a "disputer" customer queries an invoice at its first overdue reminder. */
  query: 0.5,
  /** Chance a customer wrongly says they've already paid. */
  saysPaid: 0.02,
}

/** Days after the due date that a customer pays with no reminders at all, by habit. */
const NATURAL: Record<Archetype, [number, number]> = { prompt: [-6, 2], steady: [4, 26], slow: [25, 75], disputer: [5, 30], promiser: [10, 40], story: [999, 999] }

export const SAMPLE_FILE = "aged-debtors-2027-01-05.csv"

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Task = { at: number; seq: number; run: () => Ev[] }

export function seed() {
  const r = mulberry32(20270301)
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
  let n = 0
  const ids: Ids = { id: (p) => `${p}-s${(++n).toString(36)}`, token: () => Array.from({ length: 12 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(r() * 32)]).join("") }
  const s: State = empty()
  const log: Ev[] = []

  /* ---- customers and invoices ---- */
  const customers = new Map<string, Customer & { archetype: Archetype; sample: SampleCustomer }>()
  for (const c of CUSTOMERS) {
    const id = `cust-${c.name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`
    customers.set(id, { id, name: c.name, kind: c.kind, contact: c.contact, email: c.email, area: c.area, archetype: c.archetype, sample: c })
  }

  type Draft = Invoice & { story?: boolean }
  const drafts: Draft[] = []
  const first = "2026-10-01", last = "2027-02-26"
  for (const c of customers.values()) {
    if (c.archetype === "story") continue
    const every = c.sample.every
    let d = addDays(first, int(0, every))
    while (daysFrom(d, last) >= 0) {
      if (isWorkingDay(d)) {
        const [lo, hi] = c.sample.range
        const total = Math.round((lo + r() * (hi - lo)) * 100 / 5) * 5
        const terms = c.kind === "consumer" ? 14 : 30
        drafts.push({ id: "", number: "", customerId: c.id, issued: d, due: addDays(d, terms), total, description: pick(c.kind === "consumer" ? JOBS.home : JOBS.trade), po: c.kind === "business" && r() < 0.5 ? `PO-${int(1000, 9899)}` : undefined })
      }
      d = addDays(d, Math.max(3, Math.round(every * (0.6 + r() * 0.8))))
    }
  }
  for (const c of customers.values()) for (const st of c.sample.story ?? []) drafts.push({ id: "", number: "", customerId: c.id, issued: st.issued, due: st.due, total: st.total, description: st.description, po: st.po, story: true })
  drafts.sort((a, b) => daysFrom(b.issued, a.issued) || a.customerId.localeCompare(b.customerId))
  drafts.forEach((d, i) => { d.number = `INV-${2041 + i}`; d.id = `inv-${d.number.toLowerCase()}` })

  /* ---- the agenda: customer and staff actions, run in time order ---- */
  const agenda: Task[] = []
  let seq = 0
  const later = (t: number, run: () => Ev[]) => agenda.push({ at: t, seq: seq++, run })
  const safe = (f: () => Ev[]) => () => { try { return f() } catch (e) { if (e instanceof RuleError) return []; throw e } }
  /** A random working-hours moment on the first working day on or after `k`. */
  const officeTime = (k: string, h0 = 11, h1 = 16) => { let d = k; while (!isWorkingDay(d)) d = addDays(d, 1); return at(d, int(h0, h1 - 1), int(0, 59)) }

  const natural = (inv: Draft) => {
    const c = customers.get(inv.customerId)!
    if (inv.story) return
    const [lo, hi] = NATURAL[c.archetype]
    const t = officeTime(addDays(inv.due, int(lo, hi)))
    later(t, safe(() => amountDue(s, inv.id) ? pay(s, { invoiceId: inv.id, amount: amountDue(s, inv.id), method: "bank_transfer", note: "Bank transfer (sample)" }, t, ids) : []))
  }

  // Before switching on: invoices already paid by 5 January never reach Billhook. The rest are imported.
  const start = todayKey(HISTORY_START)
  const opening: Invoice[] = []
  for (const inv of drafts) {
    if (daysFrom(inv.issued, start) <= 0) continue
    const c = customers.get(inv.customerId)!
    const [lo, hi] = NATURAL[c.archetype]
    const paidOn = addDays(inv.due, int(lo, hi))
    if (!inv.story && daysFrom(paidOn, start) > 0) continue
    opening.push(inv)
    if (!inv.story) {
      const t = officeTime(paidOn)
      later(t, safe(() => amountDue(s, inv.id) ? pay(s, { invoiceId: inv.id, amount: amountDue(s, inv.id), method: "bank_transfer", note: "Bank transfer (sample)" }, t, ids) : []))
    }
  }
  const used = new Set(opening.map((i) => i.customerId))
  commit(s, log, importBatch(s, { file: SAMPLE_FILE, source: "csv", customers: [...customers.values()].filter((c) => used.has(c.id)).map(strip), invoices: opening.map(clean), rejected: [], warnings: [] }, HISTORY_START, ids))

  for (const inv of drafts) {
    if (daysFrom(inv.issued, start) > 0) continue
    const t = at(inv.issued, 16, 30)
    later(t, () => [{ t: "invoice_raised", at: t, invoice: clean(inv), customer: s.customers.has(inv.customerId) ? undefined : strip(customers.get(inv.customerId)!) }])
    natural(inv)
  }

  /* ---- scripted story events (the invoices the demo opens on) ---- */
  for (const c of customers.values()) for (const st of c.sample.story ?? []) {
    const inv = drafts.find((d) => d.story && d.customerId === c.id && d.issued === st.issued)!
    for (const ev of st.events ?? []) {
      const t = at(ev.on, ev.h ?? 14, ev.min ?? 10)
      later(t, safe(() => {
        const tok = s.sentOf.get(inv.id)?.at(-1)?.token
        if (ev.kind === "query" && tok) return receiveReply(s, tok, "query", ev.text, t, ids)
        if (ev.kind === "promise" && tok) return receiveReply(s, tok, "promise", ev.text, t, ids, ev.until)
        if (ev.kind === "pay") return pay(s, { invoiceId: inv.id, amount: ev.amount ?? amountDue(s, inv.id), method: "bank_transfer", note: "Bank transfer (sample)" }, t, ids)
        return []
      }))
    }
  }

  /* ---- how customers react to a reminder ---- */
  const disputed = new Set<string>()
  const react = (rem: { invoiceId: string; step: StepId; token: string; at: number }) => {
    const inv = s.invoices.get(rem.invoiceId)!
    const c = customers.get(inv.customerId)!
    if (c.archetype === "story") return
    const firm = rem.step === "d30" ? 0.15 : rem.step === "before" ? -0.2 : 0
    const day = todayKey(rem.at)
    const overdue = rem.step === "d7" || rem.step === "d14" || rem.step === "d30"
    if (c.archetype === "disputer" && overdue && !disputed.has(c.id) && r() < RATES.query) {
      disputed.add(c.id)
      const t = officeTime(addDays(day, int(0, 1)), 11, 15)
      const text = pick(QUERIES)
      later(t, safe(() => receiveReply(s, rem.token, "query", text, t, ids)))
      const fix = officeTime(addDays(day, int(3, 8)), 14, 16)
      const credit = r() < 0.5
      later(fix, safe(() => {
        const due = amountDue(s, inv.id)
        return resolveDispute(s, inv.id, credit ? Math.round(due * 0.1 / 100) * 100 : 0, credit ? "Agreed: snagging allowance credited (sample)" : "Checked the job sheet: invoice stands (sample)", fix)
      }))
      const paid = officeTime(addDays(day, int(10, 20)))
      later(paid, safe(() => amountDue(s, inv.id) ? pay(s, { invoiceId: inv.id, amount: amountDue(s, inv.id), method: "bank_transfer", note: "Bank transfer (sample)" }, paid, ids) : []))
      return
    }
    if (r() < RATES.respond[c.archetype] + firm) {
      const t = officeTime(addDays(day, int(0, 4)), 10, 17)
      const link = r() < RATES.viaLink
      later(Math.max(t, rem.at + 30 * 60_000), safe(() => {
        const due = amountDue(s, inv.id)
        if (!due) return []
        return pay(s, { token: link ? rem.token : undefined, invoiceId: inv.id, amount: due, method: link ? "pay_link" : "bank_transfer", note: link ? undefined : "Bank transfer (sample)" }, Math.max(t, rem.at + 30 * 60_000), ids)
      }))
      return
    }
    if (overdue && r() < RATES.promise[c.archetype]) {
      const t = officeTime(addDays(day, int(0, 1)), 11, 16)
      const until = (() => { let d = addDays(day, int(4, 12)); while (!isWorkingDay(d)) d = addDays(d, 1); return d })()
      later(t, safe(() => receiveReply(s, rem.token, "promise", pick(PROMISES).replace("{day}", dayName(until)), t, ids, until)))
      if (r() < RATES.keep) {
        const p = officeTime(addDays(until, -int(0, 2)), 10, 16)
        later(Math.max(p, t + 3_600_000), safe(() => amountDue(s, inv.id) ? pay(s, { invoiceId: inv.id, amount: amountDue(s, inv.id), method: "bank_transfer", note: "Bank transfer (sample)" }, Math.max(p, t + 3_600_000), ids) : []))
      }
      return
    }
    if (overdue && r() < RATES.saysPaid) {
      const t = officeTime(day, 11, 16)
      later(t, safe(() => receiveReply(s, rem.token, "says_paid", "We paid this last week, can you check?", t, ids)))
      const chk = officeTime(addDays(day, 2), 14, 16)
      later(chk, safe(() => release(s, inv.id, "Checked the bank: not received. Told them (sample)", chk)))
    }
  }

  /* ---- run day by day: reminders at 10:00, then the day's agenda in time order ---- */
  let cursor = HISTORY_START
  for (let day = start; daysFrom(day, todayKey(DEMO_START)) > 0; day = addDays(day, 1)) {
    const sent = advance(s, cursor, at(day, 10, 1), log, ids)
    for (const e of sent) if (e.t === "reminder_sent") react({ invoiceId: e.reminder.invoiceId, step: e.reminder.step, token: e.reminder.token, at: e.at })
    cursor = at(day, 10, 1)
    const end = at(addDays(day, 1), 0)
    for (;;) {
      agenda.sort((a, b) => a.at - b.at || a.seq - b.seq)
      if (!agenda.length || agenda[0].at >= end) break
      const task = agenda.shift()!
      const t = Math.max(task.at, cursor)
      commit(s, log, task.run())
      cursor = t
    }
    cursor = Math.max(cursor, end - 60_000)
  }
  // Let anything due before 08:30 on demo morning (a lapsed promise, say) happen.
  advance(s, cursor, DEMO_START, log, ids)

  return { events: log, state: s }

  function strip(c: Customer & { archetype?: Archetype; sample?: SampleCustomer }): Customer {
    return { id: c.id, name: c.name, kind: c.kind, contact: c.contact, email: c.email, area: c.area }
  }
  function clean(d: Draft): Invoice {
    const { story: _story, ...inv } = d
    void _story
    return inv
  }
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const dayName = (k: string) => DAYS[weekday(k)]

const QUERIES = [
  "Two of the shelving units were short on the delivery note. Can you check before we pay?",
  "The invoice has 3 days' labour but the guys were only on site for 2. Can you look at it?",
  "We're still waiting on the snagging list being finished, can we hold this until then?",
]
const PROMISES = [
  "Sorry, this got stuck in approvals. It'll go out on {day}.",
  "Our payment run is on {day}, you're on it.",
  "Apologies, cash is tight this month. We'll pay in full by {day}.",
]
