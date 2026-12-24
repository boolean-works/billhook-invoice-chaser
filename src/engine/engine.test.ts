import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { autoMap, parseCsv, parseDate, parseMoney, validate } from "./csv"
import { activePause, advance, amountDue, commit, empty, importBatch, nextSlot, pay, receiveReply, recordPromise, resolveDispute, saveLadder, status, upcoming, type Ids, type State } from "./engine"
import { checkRendered, DEFAULT_STEPS, lintStep, render } from "./templates"
import { at, todayKey, whenLabel } from "./time"
import type { Customer, Ev, Invoice } from "./types"

let n = 0
const ids: Ids = { id: (p) => `${p}-${++n}`, token: () => `tok${++n}` }

function world(invoices: Partial<Invoice>[], kind: "business" | "consumer" = "business", importAt = at("2027-03-01", 9)) {
  const s = empty(), log: Ev[] = []
  const customers: Customer[] = [{ id: "c1", name: "Test Café", kind, contact: "Kirsty", email: "kirsty@example.com" }, { id: "c2", name: "Other Shop", kind: "business", contact: "Euan", email: "euan@example.com" }]
  const inv = invoices.map((x, i) => ({ id: `i${i}`, number: `INV-${i}`, customerId: "c1", issued: "2027-01-01", due: "2027-03-10", total: 100000, description: "Job", ...x }))
  commit(s, log, importBatch(s, { file: "t.csv", source: "csv", customers, invoices: inv, rejected: [], warnings: [] }, importAt, ids))
  return { s, log }
}

test("send slots: 10:00 on working days only, skipping weekends and Scottish bank holidays", () => {
  assert.equal(whenLabel(nextSlot(at("2027-03-05", 11))), "Mon 8 Mar, 10:00") // Friday after 10:00 → Monday
  assert.equal(whenLabel(nextSlot(at("2027-03-25", 12))), "Mon 29 Mar, 10:00") // Good Friday 26 Mar is a holiday
  assert.equal(whenLabel(nextSlot(at("2027-01-01", 8))), "Tue 5 Jan, 10:00") // 1 Jan and the 2nd January holiday (Mon 4 Jan)
  assert.equal(whenLabel(nextSlot(at("2027-03-30", 9, 59))), "Tue 30 Mar, 10:00")
  // Across the clock change (28 Mar 2027): still 10:00 London time.
  assert.equal(whenLabel(nextSlot(at("2027-03-29", 0))), "Mon 29 Mar, 10:00")
})

test("ladder: an invoice imported late gets only the most recent step, and the rest are recorded as superseded", () => {
  const { s, log } = world([{ due: "2027-02-10" }]) // 19 days late on 1 Mar
  const u = upcoming(s, at("2027-03-01", 9))[0]
  assert.equal(u.step, "d14")
  assert.deepEqual(u.supersedes, ["before", "due", "d7"])
  const evs = advance(s, at("2027-03-01", 9), at("2027-03-01", 11), log, ids)
  assert.deepEqual(evs.map((e) => e.t), ["reminder_skipped", "reminder_skipped", "reminder_skipped", "reminder_sent"])
  // Next is the 30-day step, on 12 Mar (30 days after 10 Feb), not before.
  assert.equal(whenLabel(upcoming(s, at("2027-03-01", 11))[0].sendAt), "Fri 12 Mar, 10:00")
})

test("ladder: steps go in order and never closer than three days apart", () => {
  const { s, log } = world([{ due: "2027-03-03" }])
  advance(s, at("2027-03-01", 9), at("2027-04-30", 12), log, ids)
  const sent = s.sentOf.get("i0")!.map((r) => `${r.step} ${todayKey(r.at)}`)
  // before (28 Feb is a Sunday → Mon 1 Mar), due 3 Mar is only 2 days later → 4 Mar; d7 10 Mar; d14 17 Mar; d30 2 Apr is Good Friday? (no: Good Friday 2027 is 26 Mar) → Fri 2 Apr.
  assert.deepEqual(sent, ["before 2027-03-01", "due 2027-03-04", "d7 2027-03-10", "d14 2027-03-17", "d30 2027-04-02"])
  assert.equal(status(s, "i0", at("2027-04-30", 12)), "finished")
})

test("one email per customer per day: a second invoice waits for the next working day", () => {
  const { s } = world([{ due: "2027-03-01" }, { id: "x", number: "INV-X", due: "2027-03-01" }])
  const u = upcoming(s, at("2027-03-01", 9))
  assert.deepEqual(u.map((x) => todayKey(x.sendAt)), ["2027-03-01", "2027-03-02"])
})

test("paying in full stops the ladder; a part payment doesn't", () => {
  const { s, log } = world([{ due: "2027-03-01" }])
  advance(s, at("2027-03-01", 9), at("2027-03-01", 11), log, ids)
  const tok = s.sentOf.get("i0")![0].token
  commit(s, log, pay(s, { token: tok, amount: 40000, method: "pay_link" }, at("2027-03-01", 12), ids))
  assert.equal(amountDue(s, "i0"), 60000)
  assert.ok(upcoming(s, at("2027-03-01", 12)).length === 1)
  assert.throws(() => pay(s, { invoiceId: "i0", amount: 70000, method: "bank_transfer" }, at("2027-03-01", 13), ids), /more than/)
  commit(s, log, pay(s, { invoiceId: "i0", amount: 60000, method: "bank_transfer" }, at("2027-03-01", 13), ids))
  assert.equal(status(s, "i0", at("2027-03-02", 9)), "paid")
  assert.equal(upcoming(s, at("2027-03-01", 13)).length, 0)
  assert.equal(s.payments[0].token, tok)
})

test("a query pauses the ladder until it's resolved; a credit reduces what's owed", () => {
  const { s, log } = world([{ due: "2027-02-20" }])
  advance(s, at("2027-03-01", 9), at("2027-03-01", 11), log, ids)
  const tok = s.sentOf.get("i0")![0].token
  commit(s, log, receiveReply(s, tok, "query", "Two units were short", at("2027-03-01", 14), ids))
  assert.equal(activePause(s, "i0")?.kind, "dispute")
  assert.equal(advance(s, at("2027-03-01", 14), at("2027-03-20", 12), log, ids).length, 0)
  commit(s, log, resolveDispute(s, "i0", 10000, "Two units credited", at("2027-03-20", 14)))
  assert.equal(amountDue(s, "i0"), 90000)
  const next = upcoming(s, at("2027-03-20", 14))[0]
  assert.ok(next.sendAt >= at("2027-03-22", 10), "nobody is chased the morning after a query is settled")
  assert.equal(next.step, "d14") // the latest step that came due while it was paused
})

test("a promise pauses until two days after the promised date, then the ladder resumes", () => {
  const { s, log } = world([{ due: "2027-02-20" }])
  advance(s, at("2027-03-01", 9), at("2027-03-01", 11), log, ids)
  commit(s, log, recordPromise(s, "i0", "2027-03-05", "", at("2027-03-01", 14), ids))
  assert.throws(() => recordPromise(s, "i0", "2027-03-06", "", at("2027-03-01", 15), ids), /already paused/)
  const evs = advance(s, at("2027-03-01", 14), at("2027-03-12", 12), log, ids)
  assert.equal(evs[0].t, "pause_ended")
  assert.equal(evs[0].t === "pause_ended" && evs[0].reason, "promise_lapsed")
  assert.equal(todayKey(evs[0].at), "2027-03-08") // 5 Mar + 2 days grace → lapses at 09:00 on 8 Mar
  const sent = evs.find((e) => e.t === "reminder_sent")
  assert.ok(sent && todayKey(sent.at) === "2027-03-09")
})

test("promises: dates in the past or more than 60 days out are refused", () => {
  const { s } = world([{ due: "2027-02-20" }])
  assert.throws(() => recordPromise(s, "i0", "2027-02-27", "", at("2027-03-01", 14), ids), /passed/)
  assert.throws(() => recordPromise(s, "i0", "2027-06-01", "", at("2027-03-01", 14), ids), /payment plan/)
})

test("templates: the check blocks threats, missing pay links and interest talk outside {late_payment_line}", () => {
  for (const st of DEFAULT_STEPS) assert.deepEqual(lintStep(st).errors, [], st.id)
  const base = DEFAULT_STEPS[2]
  assert.match(lintStep({ ...base, body: base.body + "\nOtherwise we'll start legal action." }).errors.join(), /legal action/)
  assert.match(lintStep({ ...base, body: base.body + "\nWe'll pass this to a debt collector." }).errors.join(), /debt collector/)
  assert.match(lintStep({ ...base, body: base.body + "\nThis may affect your credit rating." }).errors.join(), /credit rating/)
  assert.match(lintStep({ ...base, body: base.body.replace("{pay_link}", "") }).errors.join(), /\{pay_link\}/)
  assert.match(lintStep({ ...base, body: base.body + "\nInterest is now being added." }).errors.join(), /late_payment_line/)
  assert.match(lintStep({ ...base, body: base.body + " {balance}" }).errors.join(), /isn't a placeholder/)
  assert.match(lintStep({ ...base, subject: "PAY THIS NOW PLEASE" }).warnings.join(), /shouting/)
})

test("templates: {late_payment_line} renders for business customers and is always blank for consumers", () => {
  const inv: Invoice = { id: "i", number: "INV-1", customerId: "c", issued: "2027-01-01", due: "2027-01-31", total: 120000, description: "Job" }
  const x = { invoice: inv, amountDue: 120000, today: "2027-03-02", payLink: "https://x/pay/t", lateLine: "LATE LINE" }
  const d30 = DEFAULT_STEPS[4].body
  assert.match(render(d30, { ...x, customer: { id: "c", name: "B", kind: "business", contact: "A", email: "a@example.com" } }), /LATE LINE/)
  const consumer = render(d30, { ...x, customer: { id: "c", name: "C", kind: "consumer", contact: "A", email: "a@example.com" } })
  assert.doesNotMatch(consumer, /LATE LINE/)
  assert.doesNotMatch(consumer, /\n\n\n/)
  assert.match(consumer, /£1,200\.00/)
})

test("final check before sending: threats, interest to consumers and missing pay options are refused", () => {
  assert.equal(checkRendered("Invoice 1", "Pay by card: https://x/pay/abc", "business"), null)
  assert.match(checkRendered("Invoice 1", "Pay by card: https://x/pay/abc. Bailiffs next.", "business")!, /Bailiffs/)
  assert.match(checkRendered("Invoice 1", "Pay by card: https://x/pay/abc. Statutory interest applies.", "consumer")!, /consumer/)
  assert.match(checkRendered("Invoice 1", "Please pay.", "business")!, /way to pay/)
})

test("saving the ladder: order, range and the template check are enforced", () => {
  assert.equal(saveLadder(DEFAULT_STEPS, false, 0).length, 1)
  assert.throws(() => saveLadder(DEFAULT_STEPS.map((x, i) => (i === 2 ? { ...x, offset: -5 } : x)), false, 0), /after the one before/)
  assert.throws(() => saveLadder(DEFAULT_STEPS.map((x, i) => (i === 4 ? { ...x, offset: 120 } : x)), false, 0), /90 days/)
  assert.throws(() => saveLadder(DEFAULT_STEPS.map((x) => ({ ...x, enabled: false })), false, 0), /at least one/)
  assert.throws(() => saveLadder(DEFAULT_STEPS.map((x, i) => (i === 1 ? { ...x, body: x.body + " Or else." } : x)), false, 0), /threat/)
})

test("CSV: dates, money, and the sample file's broken rows rejected with reasons", () => {
  assert.equal(parseDate("15/02/2027"), "2027-02-15")
  assert.equal(parseDate("2027-02-15"), "2027-02-15")
  assert.equal(parseDate("31/02/2027"), null)
  assert.equal(parseDate("02/15/2027"), null)
  assert.equal(parseMoney("£1,234.50"), 123450)
  assert.equal(parseMoney("-5"), null)
  const rows = parseCsv(readFileSync(new URL("../../public/sample-invoices.csv", import.meta.url), "utf8"))
  const map = autoMap(rows[0])
  for (const k of ["number", "customer", "kind", "contact", "email", "issued", "due", "total", "paid", "currency", "po", "description"] as const) assert.ok(map[k] >= 0, k)
  const r = validate(rows.slice(1), map, { today: "2027-03-01", demo: true })
  assert.equal(r.invoices.length, 9)
  assert.equal(r.rejected.length, 5)
  assert.deepEqual(r.rejected.map((x) => x.reason.split(/[:.]/)[0]), ["Demo", "Invoice date \"31/02/2027\" isn't a date (use 2027-02-15 or 15/02/2027)", "Currency EUR", "Total \"\" isn't an amount", "No customer name"])
  assert.equal(r.skippedPaid, 1)
  assert.equal(r.invoices.find((i) => i.number === "INV-3003")!.total, 65000) // £1,150 less £500 paid
  assert.equal(r.customers.find((c) => c.name === "Hazel Grant")!.kind, "consumer") // no type → consumer
  assert.equal(r.customers.find((c) => c.name === "Partick Pet Supplies")!.kind, "business")
  assert.match(r.warnings.join(" "), /treated as consumer/)
  assert.match(r.warnings.join(" "), /merged/)
})

test("import: invoices already in Billhook are left alone", () => {
  const { s } = world([{ number: "INV-0" }])
  const evs = importBatch(s as State, { file: "again.csv", source: "csv", customers: [], invoices: [{ id: "dup", number: "inv-0", customerId: "c1", issued: "2027-01-01", due: "2027-03-10", total: 5, description: "" }], rejected: [], warnings: [] }, 0, ids)
  const e = evs[0]
  assert.ok(e.t === "import_batch" && e.invoices.length === 0 && /already in Billhook/.test(e.warnings[0]))
})
