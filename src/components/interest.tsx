"use client"

import { Callout, Card, Checkbox, FormGroup, HTMLTable, InputGroup } from "@blueprintjs/core"
import { useState, useSyncExternalStore } from "react"
import { parseMoney } from "@/engine/csv"
import { calculate, pct, REFERENCE_RATES, UPLIFT, type Calc } from "@/engine/latepay"
import { dateLabel, isValidKey, longDate, todayKey } from "@/engine/time"
import type { Customer, Invoice } from "@/engine/types"
import { pounds } from "@/lib/format"

function Breakdown({ c, debt }: { c: Calc; debt: number }) {
  if (!c.applies || !c.ref) return null
  return (
    <div className="scroll-x" tabIndex={0} role="region" aria-label="Interest breakdown">
      <HTMLTable className="w-full" compact>
        <tbody>
          <tr><th scope="row">Amount owed</th><td className="num text-right">{pounds(debt)}</td></tr>
          <tr><th scope="row">Interest runs from</th><td className="text-right">{dateLabel(c.starts)}</td></tr>
          <tr><th scope="row">Rate</th><td className="text-right">{pct(c.rate!)} a year: Bank Rate on {dateLabel(c.ref.setOn)} ({pct(c.ref.bankRate)}) + {UPLIFT}%</td></tr>
          <tr><th scope="row">Days late</th><td className="num text-right">{c.days}</td></tr>
          <tr><th scope="row">Per day</th><td className="num text-right">{pounds(Math.round(c.daily))} <span className="text-ink-2">({pounds(debt)} × {pct(c.rate!)} ÷ 365)</span></td></tr>
          <tr><th scope="row">Interest so far</th><td className="num text-right" data-testid="interest">{pounds(c.interest)}</td></tr>
          <tr><th scope="row">Fixed sum (s.5A)</th><td className="num text-right" data-testid="fixed">{pounds(c.fixed)}</td></tr>
          <tr className="font-semibold"><th scope="row">Could be claimed in total</th><td className="num text-right" data-testid="claim-total">{pounds(c.total)}</td></tr>
        </tbody>
      </HTMLTable>
    </div>
  )
}

/** On an invoice: the statutory figures for business customers, and a plain "doesn't apply" for consumers. */
export function InterestPanel({ invoice, customer, owed, today }: { invoice: Invoice; customer: Customer; owed: number; today: string }) {
  if (owed === 0) return null
  if (customer.kind === "consumer") {
    return (
      <Callout title="No statutory interest on this invoice" data-testid="no-interest">
        {customer.name} is a consumer. The Late Payment Act only covers sales between businesses, so Billhook never works out or mentions interest or fixed sums for consumer invoices.
      </Callout>
    )
  }
  const c = calculate({ debt: owed, due: invoice.due, until: today, b2b: true })
  return (
    <details open className="rounded-md border border-rule bg-paper/60 p-3" data-testid="interest-panel">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Statutory late-payment interest (business customers only)</summary>
      <div className="mt-2 grid gap-2">
        {c.applies ? <Breakdown c={c} debt={owed} /> : <p className="m-0">{c.reason}</p>}
        <p className="m-0 text-[0.9rem] text-ink-2">Billhook never adds this to an invoice or a reminder by itself. It&apos;s here so you know where you stand. Not legal advice: if your terms set their own late-payment charge, those apply instead.</p>
      </div>
    </details>
  )
}

const subscribe = () => () => {}

/** The public calculator: any amount and dates, business to business only. */
export function Calculator() {
  const today = useSyncExternalStore(subscribe, () => todayKey(Date.now()), () => null)
  const [amount, setAmount] = useState("2,400.00")
  const [due, setDue] = useState("2026-11-30")
  const [until, setUntil] = useState("")
  const [b2b, setB2b] = useState(false)
  const end = until || today || ""
  const debt = parseMoney(amount)
  const valid = debt !== null && isValidKey(due) && isValidKey(end)
  const c = valid ? calculate({ debt: debt!, due, until: end, b2b }) : null
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <Card className="grid gap-3">
        <FormGroup label="Amount owed (£, including VAT)" labelFor="amount" className="!mb-0"><InputGroup id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></FormGroup>
        <FormGroup label="Date it was due" labelFor="due" helperText="If no date was agreed, 30 days after the work was done or the invoice arrived, whichever is later" className="!mb-0"><InputGroup id="due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></FormGroup>
        <FormGroup label="Paid on (or work out to)" labelFor="until" helperText="Leave blank for today" className="!mb-0"><InputGroup id="until" type="date" value={end} onChange={(e) => setUntil(e.target.value)} /></FormGroup>
        <Checkbox large checked={b2b} onChange={(e) => setB2b(e.currentTarget.checked)} label="Both of us are businesses (not a sale to a consumer)" />
      </Card>
      <Card className="grid content-start gap-3" aria-live="polite">
        <h2 className="m-0 text-[1.35rem] font-bold">What could be claimed</h2>
        {!valid && <p className="m-0">Enter an amount and two dates.</p>}
        {c && !c.applies && <Callout intent={b2b ? "none" : "warning"} data-testid="calc-reason">{c.reason}</Callout>}
        {c && c.applies && <Breakdown c={c} debt={debt!} />}
        {c?.ref?.note && <p className="m-0 text-[0.9rem] text-ink-2">{c.ref.note}</p>}
        <p className="m-0 text-[0.9rem] text-ink-2">Simple interest, worked out per day. Reasonable recovery costs above the fixed sum can also be claimed, but aren&apos;t included. Not legal advice.</p>
      </Card>
    </div>
  )
}

export function RateTable() {
  return (
    <div className="scroll-x" tabIndex={0} role="region" aria-label="Statutory interest rates">
      <HTMLTable className="w-full" compact striped>
        <thead><tr><th>If interest starts between</th><th>Bank Rate on</th><th className="text-right">Bank Rate</th><th className="text-right">Statutory rate</th></tr></thead>
        <tbody>
          {REFERENCE_RATES.map((r) => (
            <tr key={r.from}><td>{longDate(r.from)} and {longDate(r.to)}</td><td>{longDate(r.setOn)}</td><td className="num text-right">{pct(r.bankRate)}</td><td className="num text-right font-semibold">{pct(r.bankRate + UPLIFT)}</td></tr>
          ))}
        </tbody>
      </HTMLTable>
    </div>
  )
}
