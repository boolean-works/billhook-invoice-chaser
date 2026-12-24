"use client"

import { Card, HTMLTable, Tag } from "@blueprintjs/core"
import Link from "next/link"
import { useState } from "react"
import { amountDue, compose, upcoming, type State } from "@/engine/engine"
import { todayKey, whenLabel } from "@/engine/time"
import { MailCard } from "@/components/mail-card"
import { Loading, PageHead } from "@/components/ui"
import { useDemo, withOrigin } from "@/lib/demo"
import { pounds, STEP_LABEL } from "@/lib/format"

export function Outbox() {
  const d = useDemo()
  return (
    <>
      <PageHead kicker="Outbox" title="What went out, and what goes next.">
        <p>Sandbox: nothing here is emailed. Each reminder carries a pay-now link for its own invoice, and a reply from the customer pauses the ladder before anything else goes.</p>
      </PageHead>
      {!d.state ? <Loading /> : <Body s={d.state} now={d.now} />}
    </>
  )
}

function Body({ s, now }: { s: State; now: number }) {
  const [shown, setShown] = useState(12)
  const next = upcoming(s, now).slice(0, 30)
  const [peek, setPeek] = useState<string | null>(null)
  const sent = [...s.sent].reverse()
  return (
    <div className="grid gap-8">
      <section aria-labelledby="queued">
        <h2 id="queued" className="mb-2 text-[1.45rem] font-bold">Queued</h2>
        <Card className="!p-0">
          <div className="scroll-x" tabIndex={0} role="region" aria-label="Queued reminders">
            <HTMLTable className="w-full" compact striped>
              <thead><tr><th>When</th><th>Customer</th><th className="text-right">Owed</th><th>Reminder</th><th><span className="sr-only">Preview</span></th></tr></thead>
              <tbody>
                {next.map((u) => {
                  const inv = s.invoices.get(u.invoiceId)!, c = s.customers.get(u.customerId)!
                  return (
                    <tr key={u.invoiceId}>
                      <td className="whitespace-nowrap">{whenLabel(u.sendAt)}</td>
                      <td><span className="font-semibold">{c.name}</span><br /><span className="font-mono text-[0.85rem] text-ink-2">{inv.number}</span></td>
                      <td className="num text-right">{pounds(amountDue(s, inv.id))}</td>
                      <td>{STEP_LABEL[u.step]}{u.supersedes.length > 0 && <><br /><span className="text-[0.85rem] text-ink-2">skips {u.supersedes.map((x) => STEP_LABEL[x].toLowerCase()).join(", ")}</span></>}</td>
                      <td><button type="button" className="bp6-button bp6-minimal" onClick={() => setPeek(peek === u.invoiceId ? null : u.invoiceId)} aria-expanded={peek === u.invoiceId}>{peek === u.invoiceId ? "Hide" : "Preview"}</button></td>
                    </tr>
                  )
                })}
                {next.length === 0 && <tr><td colSpan={5}>Nothing queued.</td></tr>}
              </tbody>
            </HTMLTable>
          </div>
          {peek && (() => {
            const u = next.find((x) => x.invoiceId === peek)
            if (!u) return null
            const m = compose(s, u.invoiceId, u.step, todayKey(u.sendAt), "(made-when-sent)")
            return (
              <div className="border-t border-rule px-4 py-3">
                <p className="m-0 font-semibold">{m.subject}</p>
                <p className="m-0 mb-2 text-[0.9rem] text-ink-2">To {m.to} · {whenLabel(u.sendAt)} · <Tag minimal round>Preview</Tag></p>
                <div className="mail">{withOrigin(m.body)}</div>
              </div>
            )
          })()}
        </Card>
      </section>

      <section aria-labelledby="sent">
        <h2 id="sent" className="mb-2 text-[1.45rem] font-bold">Sent ({sent.length})</h2>
        <p className="mb-3 text-ink-2">Newest first. Open an <Link href="/invoices">invoice</Link> to see its whole history.</p>
        <div className="grid gap-3">
          {sent.slice(0, shown).map((r, i) => <MailCard key={r.id} s={s} r={r} open={i === 0} />)}
        </div>
        {shown < sent.length && <button type="button" className="bp6-button bp6-large mt-3" onClick={() => setShown((n) => n + 20)}>Show older reminders</button>}
      </section>
    </div>
  )
}
