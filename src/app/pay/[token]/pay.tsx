"use client"

import { Button, Callout, Card } from "@blueprintjs/core"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useState } from "react"
import { BUSINESS } from "@/engine/business"
import { amountDue, pay } from "@/engine/engine"
import { dateLabel } from "@/engine/time"
import { Loading } from "@/components/ui"
import { useDemo } from "@/lib/demo"
import { pounds } from "@/lib/format"

/**
 * The pay-now page a reminder links to. In the demo it's a sandbox: pressing pay records the payment in this browser.
 * With Stripe switched on, this is where Checkout would open (see /api/stripe/checkout).
 */
export function PayPage() {
  const { token } = useParams<{ token: string }>()
  const d = useDemo()
  const [done, setDone] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  if (!d.state) return <Loading />
  const s = d.state
  const r = s.byToken.get(token)
  if (!r) return <Callout intent="warning" title="That pay link isn't valid">Pay links are made when a reminder is sent. Open one from the <Link href="/outbox">outbox</Link>.</Callout>
  const inv = s.invoices.get(r.invoiceId)!
  const c = s.customers.get(inv.customerId)!
  const owed = amountDue(s, inv.id)
  return (
    <div className="grid gap-4">
      <p className="m-0 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">Sandbox pay page · no card is charged</p>
      <h1 className="m-0 text-[2rem] font-bold">Pay {BUSINESS.name}</h1>
      <Card className="grid gap-1.5">
        <p className="m-0"><span className="text-ink-2">Invoice</span> <span className="font-mono font-semibold">{inv.number}</span></p>
        <p className="m-0"><span className="text-ink-2">For</span> {inv.description}</p>
        <p className="m-0"><span className="text-ink-2">Billed to</span> {c.name}</p>
        <p className="m-0"><span className="text-ink-2">Due</span> {dateLabel(inv.due)}</p>
        <p className="m-0 mt-2 display text-[1.8rem] font-bold" data-testid="owed">{pounds(owed)}</p>
      </Card>
      {done ? (
        <Callout intent="success" title="Paid" role="status">
          {done} <Link href="/outbox">Back to the outbox</Link> or <Link href={`/invoices?i=${inv.id}`}>see the invoice</Link>.
        </Callout>
      ) : owed === 0 ? (
        <Callout intent="success" title="Nothing to pay">This invoice is already paid. Thank you.</Callout>
      ) : (
        <>
          <Button intent="success" size="large" onClick={() => {
            const res = d.act((st, now, ids) => pay(st, { token, amount: amountDue(st, inv.id), method: "pay_link" }, now, ids))
            if (res.ok) setDone(`${pounds(owed)} received for ${inv.number}. The invoice is settled and its reminders have stopped.`)
            else setErr(res.error)
          }}>Pay {pounds(owed)} by card (sandbox)</Button>
          {err && <Callout intent="danger" role="alert">{err}</Callout>}
          <p className="m-0 text-[0.95rem] text-ink-2">With Stripe switched on, this button opens Stripe Checkout for exactly this invoice, and Stripe&apos;s signed webhook marks it paid.</p>
        </>
      )}
    </div>
  )
}
