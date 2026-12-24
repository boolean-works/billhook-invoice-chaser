"use client"

import { Button, Card, HTMLTable } from "@blueprintjs/core"
import Link from "next/link"
import { BUSINESS } from "@/engine/business"
import { amountDue, upcoming, type State } from "@/engine/engine"
import { aged, needsCall } from "@/engine/stats"
import { whenLabel } from "@/engine/time"
import { KindTag, Loading, PageHead, Stat } from "@/components/ui"
import { useDemo } from "@/lib/demo"
import { plural, pounds, STEP_LABEL } from "@/lib/format"

export function DemoHome() {
  const d = useDemo()
  const s = d.state
  return (
    <>
      <PageHead kicker={`Sample business · ${BUSINESS.name}`} title="Monday morning. The reminders are lined up.">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Press <strong>Next send</strong> on the clock. Every reminder goes at 10:00 on a working day, never at weekends or on Scottish bank holidays.</li>
          <li>In the <Link href="/outbox">outbox</Link>, open a reminder and <strong>pay it as the customer</strong> through its pay-now link. The invoice is marked paid and its ladder stops.</li>
          <li>Reply to another as the customer to <strong>query the invoice</strong> or <strong>promise to pay</strong>. The ladder pauses straight away.</li>
          <li>Open an invoice for a <Link href="/invoices">business customer</Link> to see statutory late-payment interest worked out. Consumer invoices never show it.</li>
        </ol>
      </PageHead>
      {!s ? <Loading /> : <Body st={s} now={d.now} reset={d.reset} />}
    </>
  )
}

function Body({ st, now, reset }: { st: State; now: number; reset: () => void }) {
    const d = { now, reset }
    const list = upcoming(st, d.now)
    const first = list[0]
    const batch = first ? list.filter((u) => u.sendAt === first.sendAt) : []
    const a = aged(st, d.now)
    const paused = [...st.pauses.values()].filter((p) => !p.endedAt)
    const calls = needsCall(st, d.now)
    return (
      <div className="grid gap-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat value={pounds(a.total)} label="Owed to the business" note={`${plural(a.rows.reduce((x, r) => x + r.count, 0), "open invoice")}`} />
          <Stat value={pounds(a.overdue)} label="Of that, overdue" note={`${plural(a.rows.slice(1).reduce((x, r) => x + r.count, 0), "invoice")}`} />
          <Stat value={batch.length} label={first ? `Reminders at ${whenLabel(first.sendAt)}` : "Reminders queued"} note="One email per customer per day at most" testId="batch-count" />
          <Stat value={paused.length} label="Paused" note="Queries, promises and holds" />
        </div>

        <section aria-labelledby="next-batch">
          <h2 id="next-batch" className="mb-2 text-[1.45rem] font-bold">{first ? `Going at ${whenLabel(first.sendAt)}` : "Nothing queued"}</h2>
          <Card className="!p-0">
            <div className="scroll-x" tabIndex={0} role="region" aria-label="Next reminders">
              <HTMLTable className="w-full" compact striped>
                <thead><tr><th>Customer</th><th>Invoice</th><th className="text-right">Owed</th><th>Reminder</th></tr></thead>
                <tbody>
                  {batch.map((u) => {
                    const inv = st.invoices.get(u.invoiceId)!, c = st.customers.get(u.customerId)!
                    return (
                      <tr key={u.invoiceId}>
                        <td><span className="font-semibold">{c.name}</span> <span className="hidden sm:inline"><KindTag kind={c.kind} /></span></td>
                        <td className="font-mono text-[0.9rem]"><Link href={`/invoices?i=${inv.id}`}>{inv.number}</Link></td>
                        <td className="num text-right">{pounds(amountDue(st, inv.id))}</td>
                        <td>{STEP_LABEL[u.step]}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </HTMLTable>
            </div>
          </Card>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="paused">
            <h2 id="paused" className="mb-2 text-[1.45rem] font-bold">Paused, and why</h2>
            <Card className="grid gap-3">
              {paused.length === 0 && <p className="m-0">Nothing is paused.</p>}
              {paused.map((p) => {
                const inv = st.invoices.get(p.invoiceId)!, c = st.customers.get(inv.customerId)!
                return (
                  <div key={p.id} className="border-b border-rule pb-3 last:border-0 last:pb-0">
                    <p className="m-0 font-semibold">{c.name} · <Link href={`/invoices?i=${inv.id}`} className="font-mono">{inv.number}</Link></p>
                    <p className="m-0 text-[0.95rem] text-ink-2">{p.kind === "dispute" ? "Query" : p.kind === "promise" ? `Promised by ${p.until}` : "Hold"}: {p.note}</p>
                  </div>
                )
              })}
            </Card>
          </section>
          <section aria-labelledby="calls">
            <h2 id="calls" className="mb-2 text-[1.45rem] font-bold">Needs a phone call</h2>
            <Card className="grid gap-3">
              <p className="m-0 text-[0.95rem] text-ink-2">The ladder has run out and it&apos;s still unpaid a week later. Billhook stops emailing and hands it to a person.</p>
              {calls.length === 0 && <p className="m-0">Nobody right now.</p>}
              {calls.map((inv) => (
                <p key={inv.id} className="m-0"><span className="font-semibold">{st.customers.get(inv.customerId)!.name}</span> · <Link href={`/invoices?i=${inv.id}`} className="font-mono">{inv.number}</Link> · {pounds(amountDue(st, inv.id))}</p>
              ))}
            </Card>
          </section>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/outbox" className="bp6-button bp6-intent-primary bp6-large" data-btn>Open the outbox</Link>
          <Button size="large" variant="outlined" onClick={() => d.reset()}>Reset the demo</Button>
        </div>
      </div>
    )
}
