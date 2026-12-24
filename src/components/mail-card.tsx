"use client"

import { Button, Card, FormGroup, InputGroup, Tag, TextArea } from "@blueprintjs/core"
import Link from "next/link"
import { useState } from "react"
import { activePause, amountDue, receiveReply, type SentRec, type State } from "@/engine/engine"
import { addDays, stampLabel, todayKey } from "@/engine/time"
import type { ReplyIntent } from "@/engine/types"
import { useDemo, withOrigin } from "@/lib/demo"
import { STEP_LABEL } from "@/lib/format"
import { StatusTag } from "./ui"

const CANNED: Record<Exclude<ReplyIntent, "other">, string> = {
  query: "Before we pay, can you check the invoice? Part of the job isn't finished yet.",
  promise: "Sorry, this was missed. We'll pay it in full by the date below.",
  says_paid: "We paid this last week. Can you check your bank?",
}

/** One sent reminder, as the customer received it, with the things a customer might do next. */
export function MailCard({ s, r, open: startOpen = false }: { s: State; r: SentRec; open?: boolean }) {
  const d = useDemo()
  const [open, setOpen] = useState(startOpen)
  const [reply, setReply] = useState<Exclude<ReplyIntent, "other"> | null>(null)
  const [text, setText] = useState("")
  const [until, setUntil] = useState(() => addDays(todayKey(d.now), 7))
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const inv = s.invoices.get(r.invoiceId)!
  const c = s.customers.get(r.customerId)!
  const owed = amountDue(s, inv.id)
  const paused = activePause(s, inv.id)
  const replies = s.replies.filter((x) => x.token === r.token)

  const send = () => {
    if (!reply) return
    const res = d.act((st, now, ids) => receiveReply(st, r.token, reply, text || CANNED[reply], now, ids, reply === "promise" ? until : undefined))
    setMsg(res.ok ? { ok: true, text: reply === "query" ? "Query received: reminders for this invoice are paused until someone resolves it." : reply === "promise" ? `Promise recorded: reminders pause until two days after ${until}.` : "Held: no reminders until someone checks the bank." } : { ok: false, text: res.error })
    if (res.ok) { setReply(null); setText("") }
  }

  return (
    <Card className="!p-0" data-testid="mail">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-rule px-4 py-3">
        <div className="min-w-0">
          <p className="m-0 font-semibold">{r.subject}</p>
          <p className="m-0 text-[0.9rem] text-ink-2">To {c.name} &lt;{r.to}&gt; · {stampLabel(r.at)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Tag minimal round>{STEP_LABEL[r.step]}</Tag>
          <StatusTag s={s} invoiceId={inv.id} now={d.now} />
        </div>
      </div>
      <div className="px-4 py-3">
        {open ? <div className="mail">{withOrigin(r.body)}</div> : <p className="m-0 line-clamp-2 text-ink-2">{withOrigin(r.body).split("\n").filter(Boolean).slice(1, 2).join(" ")}</p>}
        <Button className="mt-2" variant="minimal" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Hide the email" : "Show the email"}</Button>
        {replies.map((x, i) => (
          <div key={i} className="mt-3 rounded-md border border-rule bg-paper px-3 py-2 text-[0.95rem]">
            <span className="font-semibold">{c.contact} replied</span> · {stampLabel(x.at)}<br />{x.text}
          </div>
        ))}
      </div>
      {owed > 0 && !paused && (
        <div className="border-t border-rule bg-paper/60 px-4 py-3">
          <p className="m-0 mb-2 text-[0.9rem] font-semibold text-ink-2">Act as {c.contact} (the customer):</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/pay/${r.token}`} className="bp6-button bp6-intent-success" data-btn>Pay now</Link>
            <Button variant="outlined" onClick={() => setReply("query")} active={reply === "query"}>Query the invoice</Button>
            <Button variant="outlined" onClick={() => setReply("promise")} active={reply === "promise"}>Promise to pay</Button>
            <Button variant="outlined" onClick={() => setReply("says_paid")} active={reply === "says_paid"}>Say it&apos;s paid</Button>
          </div>
          {reply && (
            <div className="mt-3 grid gap-2">
              <FormGroup label="Their reply" labelFor={`reply-${r.id}`} className="!mb-0">
                <TextArea id={`reply-${r.id}`} fill rows={2} value={text} placeholder={CANNED[reply]} onChange={(e) => setText(e.target.value)} />
              </FormGroup>
              {reply === "promise" && (
                <FormGroup label="Promised to pay by" labelFor={`until-${r.id}`} className="!mb-0">
                  <InputGroup id={`until-${r.id}`} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
                </FormGroup>
              )}
              <div><Button intent="primary" onClick={send}>Send reply</Button></div>
            </div>
          )}
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`m-0 border-t border-rule px-4 py-2.5 text-[0.95rem] ${msg.ok ? "bg-moss-soft text-moss" : "bg-brick-soft text-brick"}`}>{msg.text}</p>}
    </Card>
  )
}
