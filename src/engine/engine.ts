import { MAX_PROMISE_DAYS, MIN_GAP_DAYS, PROMISE_GRACE_DAYS, SEND_HOUR } from "./business"
import { isBankHoliday } from "./holidays"
import { lateLine } from "./latepay"
import { DEFAULT_STEPS, lintStep, render, stepIndex } from "./templates"
import { DAY, addDays, at, dayNo, daysFrom, todayKey, weekday } from "./time"
import type { Customer, Ev, Invoice, PayMethod, Pause, PauseKind, Payment, Rejected, Reminder, ReplyIntent, Step, StepId } from "./types"

export class RuleError extends Error {}

export interface Ids { id: (prefix: string) => string; token: () => string }

export interface PaymentRec extends Payment { at: number }
export interface CreditRec { invoiceId: string; amount: number; note: string; at: number }
export interface SentRec extends Reminder { at: number }
export interface PauseRec extends Pause { endedAt?: number; endReason?: string; endNote?: string }
export interface ReplyRec { invoiceId: string; text: string; intent: ReplyIntent; token?: string; at: number }
export interface SkipRec { invoiceId: string; step: StepId; reason: string; at: number }
export interface Batch { batchId: string; file: string; source: string; at: number; customers: number; invoices: number; rejected: Rejected[]; warnings: string[] }

export interface State {
  at: number
  customers: Map<string, Customer>
  invoices: Map<string, Invoice>
  byNumber: Map<string, string>
  /** When each invoice arrived in Billhook. */
  addedAt: Map<string, number>
  steps: Step[]
  mentionInterest: boolean
  sent: SentRec[]
  sentOf: Map<string, SentRec[]>
  byToken: Map<string, SentRec>
  skipped: SkipRec[]
  payments: PaymentRec[]
  paymentsOf: Map<string, PaymentRec[]>
  credits: CreditRec[]
  creditsOf: Map<string, CreditRec[]>
  pauses: Map<string, PauseRec>
  pausesOf: Map<string, PauseRec[]>
  replies: ReplyRec[]
  batches: Batch[]
}

export function empty(): State {
  return {
    at: 0, customers: new Map(), invoices: new Map(), byNumber: new Map(), addedAt: new Map(), steps: DEFAULT_STEPS.map((s) => ({ ...s })), mentionInterest: false,
    sent: [], sentOf: new Map(), byToken: new Map(), skipped: [], payments: [], paymentsOf: new Map(), credits: [], creditsOf: new Map(),
    pauses: new Map(), pausesOf: new Map(), replies: [], batches: [],
  }
}

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]) }

function addInvoice(s: State, inv: Invoice, at: number) {
  s.invoices.set(inv.id, { ...inv })
  s.byNumber.set(inv.number.toLowerCase(), inv.id)
  s.addedAt.set(inv.id, at)
}

export function apply(s: State, e: Ev): State {
  s.at = Math.max(s.at, e.at)
  switch (e.t) {
    case "import_batch":
      for (const c of e.customers) s.customers.set(c.id, { ...c })
      for (const i of e.invoices) addInvoice(s, i, e.at)
      s.batches.push({ batchId: e.batchId, file: e.file, source: e.source, at: e.at, customers: e.customers.length, invoices: e.invoices.length, rejected: e.rejected, warnings: e.warnings })
      break
    case "invoice_raised":
      if (e.customer) s.customers.set(e.customer.id, { ...e.customer })
      addInvoice(s, e.invoice, e.at)
      break
    case "ladder_saved": s.steps = e.steps.map((x) => ({ ...x })); s.mentionInterest = e.mentionInterest; break
    case "reminder_sent": {
      const r: SentRec = { ...e.reminder, at: e.at }
      s.sent.push(r); push(s.sentOf, r.invoiceId, r); s.byToken.set(r.token, r)
      break
    }
    case "reminder_skipped": s.skipped.push({ invoiceId: e.invoiceId, step: e.step, reason: e.reason, at: e.at }); break
    case "payment_received": { const p = { ...e.payment, at: e.at }; s.payments.push(p); push(s.paymentsOf, p.invoiceId, p); break }
    case "credit_issued": { const c = { invoiceId: e.invoiceId, amount: e.amount, note: e.note, at: e.at }; s.credits.push(c); push(s.creditsOf, c.invoiceId, c); break }
    case "reply_received": s.replies.push({ invoiceId: e.invoiceId, text: e.text, intent: e.intent, token: e.token, at: e.at }); break
    case "pause_started": { const p = { ...e.pause }; s.pauses.set(p.id, p); push(s.pausesOf, p.invoiceId, p); break }
    case "pause_ended": { const p = s.pauses.get(e.pauseId); if (p && !p.endedAt) { p.endedAt = e.at; p.endReason = e.reason; p.endNote = e.note } break }
  }
  return s
}

export const fold = (evs: Ev[]) => evs.reduce(apply, empty())
export function commit(s: State, log: Ev[], evs: Ev[]) { for (const e of evs) { apply(s, e); log.push(e) } return evs }

/* ------------------------------------------------------------------ balances */

const sum = (xs: { amount: number }[] | undefined) => (xs ?? []).reduce((a, x) => a + x.amount, 0)
/** What's still owed on an invoice. With `asOf`, only payments and credits up to that moment count. */
export function amountDue(s: State, invoiceId: string, asOf?: number) {
  const inv = s.invoices.get(invoiceId)
  if (!inv) return 0
  const paid = asOf === undefined ? sum(s.paymentsOf.get(invoiceId)) : sum(s.paymentsOf.get(invoiceId)?.filter((p) => p.at <= asOf))
  const credit = asOf === undefined ? sum(s.creditsOf.get(invoiceId)) : sum(s.creditsOf.get(invoiceId)?.filter((c) => c.at <= asOf))
  return Math.max(0, inv.total - paid - credit)
}
export const paidAt = (s: State, invoiceId: string) => amountDue(s, invoiceId) === 0 ? Math.max(...(s.paymentsOf.get(invoiceId) ?? []).map((p) => p.at), ...(s.creditsOf.get(invoiceId) ?? []).map((c) => c.at)) : undefined
export const activePause = (s: State, invoiceId: string) => (s.pausesOf.get(invoiceId) ?? []).find((p) => !p.endedAt)

export type Status = "paid" | "paused" | "not_due" | "overdue" | "finished"
export function status(s: State, invoiceId: string, now: number): Status {
  if (amountDue(s, invoiceId) === 0) return "paid"
  if (activePause(s, invoiceId)) return "paused"
  const inv = s.invoices.get(invoiceId)!
  if (daysFrom(inv.due, todayKey(now)) <= 0) return "not_due"
  const last = s.sentOf.get(invoiceId)?.at(-1)
  const lastEnabled = s.steps.filter((x) => x.enabled).at(-1)
  if (last && lastEnabled && stepIndex(last.step) >= stepIndex(lastEnabled.id)) return "finished"
  return "overdue"
}

/* ------------------------------------------------------------------ send slots */

export const isWorkingDay = (k: string) => { const d = weekday(k); return d !== 0 && d !== 6 && !isBankHoliday(k) }

/** The first 10:00 on a working day at or after `t`. */
export function nextSlot(t: number): number {
  let k = todayKey(t)
  for (let i = 0; i < 30; i++) {
    if (isWorkingDay(k)) { const slot = at(k, SEND_HOUR); if (slot >= t) return slot }
    k = addDays(k, 1)
  }
  throw new RuleError("No working day in the next month.")
}

export interface Upcoming { invoiceId: string; customerId: string; step: StepId; sendAt: number; supersedes: StepId[] }

/**
 * The next reminder an invoice would get if nothing changes. Steps that came and went while an invoice was paused,
 * or before it was imported, aren't all sent at once: only the most recent one goes, and the rest are recorded as
 * superseded.
 */
function nextFor(s: State, inv: Invoice, from: number): Upcoming | null {
  if (amountDue(s, inv.id) === 0 || activePause(s, inv.id)) return null
  const steps = s.steps.filter((x) => x.enabled).sort((a, b) => a.offset - b.offset)
  const sent = s.sentOf.get(inv.id) ?? []
  const last = sent.at(-1)
  const after = last ? steps.filter((x) => stepIndex(x.id) > stepIndex(last.step)) : steps
  if (!after.length) return null
  const today = todayKey(from)
  const past = after.filter((x) => daysFrom(addDays(inv.due, x.offset), today) >= 0)
  const step = past.at(-1) ?? after[0]
  const stepDate = addDays(inv.due, step.offset)
  let earliest = Math.max(from, at(stepDate, 0), s.addedAt.get(inv.id) ?? 0)
  if (last) earliest = Math.max(earliest, at(addDays(todayKey(last.at), MIN_GAP_DAYS), 0))
  // A pause that just ended counts like a reminder for the gap: nobody gets chased the morning after a promise lapses.
  const ended = (s.pausesOf.get(inv.id) ?? []).filter((p) => p.endedAt).map((p) => p.endedAt!)
  if (ended.length) earliest = Math.max(earliest, at(addDays(todayKey(Math.max(...ended)), 1), 0))
  return { invoiceId: inv.id, customerId: inv.customerId, step: step.id, sendAt: nextSlot(earliest), supersedes: past.slice(0, -1).map((x) => x.id) }
}

/** Every reminder that's coming, earliest first, with no customer getting more than one email a day. */
export function upcoming(s: State, from: number): Upcoming[] {
  const raw = [...s.invoices.values()].map((inv) => nextFor(s, inv, from)).filter((x): x is Upcoming => !!x)
  raw.sort((a, b) => a.sendAt - b.sendAt || stepIndex(b.step) - stepIndex(a.step) || daysFrom(s.invoices.get(b.invoiceId)!.due, s.invoices.get(a.invoiceId)!.due) || a.invoiceId.localeCompare(b.invoiceId))
  const used = new Set((s.sent.filter((r) => r.at >= from - DAY)).map((r) => `${r.customerId}|${todayKey(r.at)}`))
  const out: Upcoming[] = []
  for (const u of raw) {
    let t = u.sendAt
    while (used.has(`${u.customerId}|${todayKey(t)}`)) t = nextSlot(at(addDays(todayKey(t), 1), 0))
    used.add(`${u.customerId}|${todayKey(t)}`)
    out.push({ ...u, sendAt: t })
  }
  return out.sort((a, b) => a.sendAt - b.sendAt || a.invoiceId.localeCompare(b.invoiceId))
}

/** Promises that run out: two days after the promised date, the ladder picks up again. */
function lapses(s: State) {
  return [...s.pauses.values()].filter((p) => !p.endedAt && p.kind === "promise" && p.until).map((p) => ({ pause: p, at: at(addDays(p.until!, PROMISE_GRACE_DAYS + 1), 9) }))
}

export function payLink(token: string) { return `{origin}/pay/${token}` }

export function compose(s: State, invoiceId: string, step: StepId, today: string, token: string) {
  const inv = s.invoices.get(invoiceId)!
  const customer = s.customers.get(inv.customerId)!
  const st = s.steps.find((x) => x.id === step)!
  const x = { customer, invoice: inv, amountDue: amountDue(s, invoiceId), today, payLink: payLink(token), lateLine: s.mentionInterest ? lateLine(inv, today) : "" }
  return { subject: render(st.subject, x), body: render(st.body, x), to: customer.email, due: x.amountDue }
}

/** Move the clock from `from` to `to`: send what's due, re-checking each invoice at the moment of sending. */
export function advance(s: State, from: number, to: number, log: Ev[], ids: Ids): Ev[] {
  const out: Ev[] = []
  let cursor = from
  for (let guard = 0; guard < 5000; guard++) {
    const u = upcoming(s, cursor)[0]
    const l = lapses(s).sort((a, b) => a.at - b.at)[0]
    const next = Math.min(u?.sendAt ?? Infinity, l?.at ?? Infinity)
    if (next > to) break
    if (l && l.at === next) {
      out.push(...commit(s, log, [{ t: "pause_ended", at: l.at, pauseId: l.pause.id, reason: "promise_lapsed", note: `No payment by ${l.pause.until}` }]))
    } else if (u) {
      const today = todayKey(u.sendAt)
      const evs: Ev[] = u.supersedes.map((step) => ({ t: "reminder_skipped", at: u.sendAt, invoiceId: u.invoiceId, step, reason: "superseded" }) as Ev)
      const token = ids.token()
      const c = compose(s, u.invoiceId, u.step, today, token)
      evs.push({ t: "reminder_sent", at: u.sendAt, reminder: { id: ids.id("r"), invoiceId: u.invoiceId, customerId: u.customerId, step: u.step, token, ...c } })
      out.push(...commit(s, log, evs))
    }
    // Same moment again: several reminders share the 10:00 slot. Each send changes state, so nothing repeats.
    cursor = next
  }
  return out
}

/* ------------------------------------------------------------------ commands */

export function saveLadder(steps: Step[], mentionInterest: boolean, at: number): Ev[] {
  if (steps.length !== DEFAULT_STEPS.length) throw new RuleError("The ladder has five steps.")
  const offsets = steps.map((x) => x.offset)
  for (let i = 1; i < offsets.length; i++) if (offsets[i] <= offsets[i - 1]) throw new RuleError("Each step has to come after the one before it.")
  if (offsets[0] < -14 || offsets.at(-1)! > 90) throw new RuleError("Keep the ladder between 14 days before and 90 days after the due date.")
  if (!steps.some((x) => x.enabled)) throw new RuleError("Switch on at least one step.")
  for (const st of steps) {
    const l = lintStep(st)
    if (l.errors.length) throw new RuleError(`${st.label}: ${l.errors[0]}`)
  }
  return [{ t: "ladder_saved", at, steps: steps.map((x) => ({ ...x })), mentionInterest }]
}

function endPauses(s: State, invoiceId: string, reason: "paid" | "resolved" | "released", at: number, note?: string): Ev[] {
  return (s.pausesOf.get(invoiceId) ?? []).filter((p) => !p.endedAt).map((p) => ({ t: "pause_ended", at, pauseId: p.id, reason, note }) as Ev)
}

/** A payment, by pay link (with the reminder's token) or recorded by staff. Paying in full ends any pause. */
export function pay(s: State, input: { invoiceId?: string; token?: string; amount: number; method: PayMethod; note?: string }, at: number, ids: Ids): Ev[] {
  const rec = input.token ? s.byToken.get(input.token) : undefined
  if (input.token && !rec) throw new RuleError("That pay link isn't valid.")
  const invoiceId = rec?.invoiceId ?? input.invoiceId
  if (!invoiceId || !s.invoices.has(invoiceId)) throw new RuleError("Unknown invoice.")
  const due = amountDue(s, invoiceId)
  if (due === 0) throw new RuleError("This invoice is already paid.")
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new RuleError("Enter an amount.")
  if (input.amount > due) throw new RuleError(`That's more than the £${(due / 100).toFixed(2)} still owed.`)
  const payment: Payment = { id: ids.id("p"), invoiceId, amount: input.amount, method: input.method, token: rec?.token, note: input.note?.slice(0, 200) }
  const evs: Ev[] = [{ t: "payment_received", at, payment }]
  if (input.amount === due) evs.push(...endPauses(s, invoiceId, "paid", at))
  return evs
}

function startPause(s: State, invoiceId: string, kind: PauseKind, note: string, via: "reply" | "staff", at: number, ids: Ids, until?: string): Ev[] {
  if (!s.invoices.has(invoiceId)) throw new RuleError("Unknown invoice.")
  if (amountDue(s, invoiceId) === 0) throw new RuleError("This invoice is already paid.")
  if (activePause(s, invoiceId)) throw new RuleError("Reminders for this invoice are already paused.")
  if (kind === "promise") {
    if (!until) throw new RuleError("Pick the date they promised to pay by.")
    const ahead = daysFrom(todayKey(at), until)
    if (ahead < 0) throw new RuleError("The promised date has already passed.")
    if (ahead > MAX_PROMISE_DAYS) throw new RuleError(`More than ${MAX_PROMISE_DAYS} days out is a payment plan: agree it with them and use a hold.`)
  }
  const pause: Pause = { id: ids.id("h"), invoiceId, kind, at, note: note.trim().slice(0, 300), via, until }
  return [{ t: "pause_started", at, pause }]
}

export const openDispute = (s: State, invoiceId: string, note: string, at: number, ids: Ids, via: "reply" | "staff" = "staff") => {
  if (note.trim().length < 3) throw new RuleError("Say what the customer is querying.")
  return startPause(s, invoiceId, "dispute", note, via, at, ids)
}
export const recordPromise = (s: State, invoiceId: string, until: string, note: string, at: number, ids: Ids, via: "reply" | "staff" = "staff") =>
  startPause(s, invoiceId, "promise", note || `Promised to pay by ${until}`, via, at, ids, until)
export const hold = (s: State, invoiceId: string, note: string, at: number, ids: Ids, via: "reply" | "staff" = "staff") => {
  if (note.trim().length < 3) throw new RuleError("Say why you're holding reminders.")
  return startPause(s, invoiceId, "hold", note, via, at, ids)
}

/** Settle a dispute: the invoice stands, or part of it is credited. Either way the ladder resumes for what's left. */
export function resolveDispute(s: State, invoiceId: string, credit: number, note: string, at: number): Ev[] {
  const p = activePause(s, invoiceId)
  if (!p || p.kind !== "dispute") throw new RuleError("There's no open query on this invoice.")
  const due = amountDue(s, invoiceId)
  if (!Number.isInteger(credit) || credit < 0) throw new RuleError("Enter a credit of £0 or more.")
  if (credit > due) throw new RuleError("The credit can't be more than what's owed.")
  const evs: Ev[] = []
  if (credit > 0) evs.push({ t: "credit_issued", at, invoiceId, amount: credit, note: note.trim().slice(0, 200) || "Credit agreed after a query" })
  evs.push({ t: "pause_ended", at, pauseId: p.id, reason: "resolved", note: note.trim().slice(0, 200) || (credit ? "Credit agreed" : "Invoice stands") })
  return evs
}

export function release(s: State, invoiceId: string, note: string, at: number): Ev[] {
  const p = activePause(s, invoiceId)
  if (!p) throw new RuleError("Reminders for this invoice aren't paused.")
  return [{ t: "pause_ended", at, pauseId: p.id, reason: "released", note: note.trim().slice(0, 200) || undefined }]
}

/**
 * A customer's reply to a reminder. A query pauses the ladder at once, a promise pauses it until just after the
 * promised date, and "we've paid" holds it until someone checks the bank. Nobody gets chased while they're talking to you.
 */
export function receiveReply(s: State, token: string, intent: ReplyIntent, text: string, at: number, ids: Ids, until?: string): Ev[] {
  const r = s.byToken.get(token)
  if (!r) throw new RuleError("Unknown reminder.")
  const t = text.trim().slice(0, 500)
  if (!t) throw new RuleError("The reply is empty.")
  const evs: Ev[] = [{ t: "reply_received", at, invoiceId: r.invoiceId, text: t, intent, token }]
  if (amountDue(s, r.invoiceId) === 0 || activePause(s, r.invoiceId)) return evs
  if (intent === "query") evs.push(...openDispute(s, r.invoiceId, t, at, ids, "reply"))
  if (intent === "promise") evs.push(...recordPromise(s, r.invoiceId, until ?? "", t, at, ids, "reply"))
  if (intent === "says_paid") evs.push(...hold(s, r.invoiceId, `Customer says it's paid: check the bank. "${t.slice(0, 120)}"`, at, ids, "reply"))
  return evs
}

/* ------------------------------------------------------------------ import */

export function importBatch(s: State, input: { file: string; source: "csv" | "xero" | "quickbooks"; customers: Customer[]; invoices: Invoice[]; rejected: Rejected[]; warnings: string[] }, at: number, ids: Ids): Ev[] {
  const fresh = input.invoices.filter((i) => !s.byNumber.has(i.number.toLowerCase()))
  const dupes = input.invoices.length - fresh.length
  const warnings = [...input.warnings]
  if (dupes) warnings.push(`${dupes} invoice${dupes === 1 ? " was" : "s were"} already in Billhook and left as they are.`)
  const used = new Set(fresh.map((i) => i.customerId))
  const customers = input.customers.filter((c) => used.has(c.id) && !s.customers.has(c.id))
  return [{ t: "import_batch", at, batchId: ids.id("batch"), file: input.file, source: input.source, customers, invoices: fresh, rejected: input.rejected, warnings }]
}

export const isOpen = (s: State, invoiceId: string) => amountDue(s, invoiceId) > 0
export const daysLate = (inv: Invoice, now: number) => daysFrom(inv.due, todayKey(now))
export const dayNumber = (t: number) => dayNo(todayKey(t))
