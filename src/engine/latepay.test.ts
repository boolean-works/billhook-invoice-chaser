import assert from "node:assert/strict"
import { test } from "node:test"
import { calculate, fixedSum, lateLine, pct, referenceFor } from "./latepay"
import { checkRendered, lintStep } from "./templates"
import type { Invoice } from "./types"

test("late payment: 8% over the Bank Rate set on 30 June or 31 December, by the half-year interest starts in", () => {
  // Interest starting 1 Jul 2025 to 31 Dec 2025 uses Bank Rate on 30 Jun 2025 (4.25%); the day before uses 31 Dec 2024's (4.75%).
  assert.equal(referenceFor("2025-07-01")!.bankRate, 4.25)
  assert.equal(referenceFor("2025-06-30")!.bankRate, 4.75)
  assert.equal(referenceFor("2026-12-31")!.bankRate, 3.75)
  assert.equal(referenceFor("2027-01-01")!.bankRate, 4)
  assert.equal(referenceFor("2027-07-01"), null)
  assert.equal(pct(12.25), "12.25%")
  assert.equal(pct(12), "12%")
  assert.equal(pct(11.5), "11.5%")
})

test("late payment: fixed sums of £40, £70 and £100 by the size of the debt", () => {
  assert.equal(fixedSum(99_999), 4_000)
  assert.equal(fixedSum(100_000), 7_000)
  assert.equal(fixedSum(999_999), 7_000)
  assert.equal(fixedSum(1_000_000), 10_000)
})

test("late payment: simple interest from the day after the due date, yearly rate ÷ 365", () => {
  // £2,400 due 30 Nov 2026, paid 29 Jan 2027: 60 days at 11.75% (3.75 + 8). 240000 × 0.1175 / 365 × 60 = 4635.6 pence.
  const c = calculate({ debt: 240_000, due: "2026-11-30", until: "2027-01-29", b2b: true })
  assert.equal(c.applies, true)
  assert.equal(c.starts, "2026-12-01")
  assert.equal(c.rate, 11.75)
  assert.equal(c.days, 60)
  assert.equal(c.interest, 4_636)
  assert.equal(c.fixed, 7_000)
  assert.equal(c.total, 240_000 + 4_636 + 7_000)
  // £6,840 due 1 Feb 2027, worked out on 1 Mar 2027: 28 days at 12% (4 + 8). 684000 × 0.12 / 365 × 28 = 6296.5 pence.
  const d = calculate({ debt: 684_000, due: "2027-02-01", until: "2027-03-01", b2b: true })
  assert.equal(d.rate, 12)
  assert.equal(d.days, 28)
  assert.equal(d.interest, 6_297)
})

test("late payment: never for consumers, not before it's late, and not outside the rate table", () => {
  const consumer = calculate({ debt: 198_000, due: "2027-02-01", until: "2027-03-01", b2b: false })
  assert.equal(consumer.applies, false)
  assert.equal(consumer.interest + consumer.fixed, 0)
  assert.match(consumer.reason!, /between businesses/)
  assert.equal(calculate({ debt: 100_000, due: "2027-03-01", until: "2027-03-01", b2b: true }).applies, false)
  assert.match(calculate({ debt: 100_000, due: "2027-06-30", until: "2027-08-01", b2b: true }).reason!, /30 June 2027/)
  assert.match(calculate({ debt: 100_000, due: "2024-12-30", until: "2025-02-01", b2b: true }).reason!, /1 January 2025/)
  assert.equal(calculate({ debt: 0, due: "2027-01-01", until: "2027-03-01", b2b: true }).applies, false)
})

test("{late_payment_line}: one neutral sentence, only once the invoice is late, and it says nothing was added", () => {
  const inv: Invoice = { id: "i1", number: "INV-1", customerId: "c1", issued: "2027-01-02", due: "2027-02-01", total: 100_000, description: "Test" }
  const line = lateLine(inv, "2027-03-01")
  assert.match(line, /12% a year/)
  assert.match(line, /Late Payment of Commercial Debts \(Interest\) Act 1998/)
  assert.match(line, /We haven't added any\./)
  assert.equal(lateLine(inv, "2027-02-01"), "")
})

test("templates: promotional wording is refused, because reminders are service messages", () => {
  const body = "Invoice INV-1 for £10.00 is overdue. Pay here: https://x.test/pay/abc"
  assert.match(checkRendered("Invoice INV-1", `${body}\nEnjoy 20% off your next job!`, "business")!, /marketing/)
  assert.match(checkRendered("Invoice INV-1", `${body}\nBook your next fit-out with us.`, "business")!, /marketing/)
  assert.match(checkRendered("Invoice INV-1", `${body}\nSign up to our newsletter.`, "consumer")!, /marketing/)
  assert.equal(checkRendered("Invoice INV-1", body, "business"), null)
  const lint = lintStep({ label: "Test", subject: "Invoice {invoice_number}", body: "Hi {contact}, {invoice_number} for {amount_due}. {pay_link}. Spring sale on now." })
  assert.ok(lint.errors.some((e) => /marketing/.test(e)), lint.errors.join(" | "))
})
