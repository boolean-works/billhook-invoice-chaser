"use client"

import { Button, Callout, Card, FormGroup, InputGroup, Switch, Tag, TextArea } from "@blueprintjs/core"
import { useState } from "react"
import { BUSINESS } from "@/engine/business"
import { saveLadder, type State } from "@/engine/engine"
import { lateLine } from "@/engine/latepay"
import { DEFAULT_STEPS, lintStep, PLACEHOLDERS, render } from "@/engine/templates"
import { addDays, todayKey } from "@/engine/time"
import type { Customer, Invoice, Step } from "@/engine/types"
import { Loading, PageHead } from "@/components/ui"
import { useDemo } from "@/lib/demo"

const TONE = { friendly: "Friendly", plain: "Plain", firm: "Firm, still polite" } as const

export function Ladder() {
  const d = useDemo()
  return (
    <>
      <PageHead kicker="Reminder ladder" title="Friendly first. Firm, never rude.">
        <p>Five steps, timed from each invoice&apos;s due date. Every email has a pay-now link. The check below won&apos;t let a template mention court, debt collectors or credit records: the aim is to get paid <em>and</em> keep the customer.</p>
      </PageHead>
      {!d.state ? <Loading /> : <Editor key={d.version > 0 ? "ready" : "x"} s={d.state} now={d.now} />}
    </>
  )
}

function Editor({ s, now }: { s: State; now: number }) {
  const d = useDemo()
  const [steps, setSteps] = useState<Step[]>(() => s.steps.map((x) => ({ ...x })))
  const [interest, setInterest] = useState(s.mentionInterest)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [who, setWho] = useState<"business" | "consumer">("business")
  const today = todayKey(now)
  const set = (i: number, patch: Partial<Step>) => setSteps((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const sample = sampleFor(who, today)
  const lints = steps.map(lintStep)
  const blocked = lints.some((l) => l.errors.length)

  return (
    <div className="grid gap-5">
      <Card className="grid gap-3">
        <Switch large checked={interest} onChange={(e) => setInterest(e.currentTarget.checked)} label="Mention statutory late-payment interest in the 30-day reminder" />
        <p className="m-0 text-[0.95rem] text-ink-2">Off by default. When it&apos;s on, <code>{"{late_payment_line}"}</code> adds one neutral sentence for <strong>business customers only</strong>. For consumers it&apos;s always blank, whatever this switch says.</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">Preview as:</span>
          <Button active={who === "business"} variant="outlined" onClick={() => setWho("business")}>A business customer</Button>
          <Button active={who === "consumer"} variant="outlined" onClick={() => setWho("consumer")}>A homeowner (consumer)</Button>
        </div>
      </Card>

      {steps.map((st, i) => {
        const l = lints[i]
        const x = { customer: sample.customer, invoice: sample.invoice, amountDue: sample.invoice.total, today: addDays(sample.invoice.due, st.offset), payLink: `${typeof window === "undefined" ? "" : window.location.origin}/pay/(made-when-sent)`, lateLine: interest ? lateLine(sample.invoice, addDays(sample.invoice.due, st.offset)) : "" }
        return (
          <Card key={st.id} className="grid gap-3" data-testid={`step-${st.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-[1.3rem] font-bold">{i + 1}. {st.label}</h2>
              <div className="flex items-center gap-2"><Tag minimal round>{TONE[st.tone]}</Tag><Switch className="!mb-0" checked={st.enabled} onChange={(e) => set(i, { enabled: e.currentTarget.checked })} label="On" /></div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="grid gap-2">
                <FormGroup label="Days from the due date" labelFor={`off-${st.id}`} helperText="Negative is before it's due" className="!mb-0">
                  <InputGroup id={`off-${st.id}`} type="number" value={String(st.offset)} onChange={(e) => set(i, { offset: Number(e.target.value) || 0 })} />
                </FormGroup>
                <FormGroup label="Subject" labelFor={`sub-${st.id}`} className="!mb-0">
                  <InputGroup id={`sub-${st.id}`} value={st.subject} onChange={(e) => set(i, { subject: e.target.value })} />
                </FormGroup>
                <FormGroup label="Email" labelFor={`body-${st.id}`} className="!mb-0">
                  <TextArea id={`body-${st.id}`} fill rows={11} value={st.body} onChange={(e) => set(i, { body: e.target.value })} />
                </FormGroup>
                {l.errors.map((e) => <Callout key={e} intent="danger" compact role="alert">{e}</Callout>)}
                {l.warnings.map((w) => <Callout key={w} intent="warning" compact>{w}</Callout>)}
              </div>
              <div>
                <p className="m-0 mb-1 text-[0.9rem] font-semibold text-ink-2">Preview: {sample.customer.name}, invoice {sample.invoice.number}</p>
                <div className="rounded-md border border-rule bg-paper p-3">
                  <p className="m-0 mb-2 font-semibold">{render(st.subject, x)}</p>
                  <div className="mail">{render(st.body, x)}</div>
                </div>
              </div>
            </div>
          </Card>
        )
      })}

      <details className="rounded-md border border-rule bg-card p-3">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Placeholders you can use</summary>
        <ul className="m-0 mt-2 grid gap-1 pl-5">
          {Object.entries(PLACEHOLDERS).map(([k, v]) => <li key={k}><code>{k}</code>: {v}</li>)}
        </ul>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <Button intent="primary" size="large" disabled={blocked} onClick={() => {
          const res = d.act((st, t) => saveLadder(steps, interest, t))
          setMsg(res.ok ? { ok: true, text: "Saved. Reminders from now on use this ladder." } : { ok: false, text: res.error })
        }}>Save the ladder</Button>
        <Button size="large" variant="outlined" onClick={() => { setSteps(DEFAULT_STEPS.map((x) => ({ ...x }))); setInterest(false) }}>Back to the defaults</Button>
        {blocked && <span className="text-brick">Fix the problems above to save.</span>}
      </div>
      {msg && <Callout intent={msg.ok ? "success" : "danger"} role={msg.ok ? "status" : "alert"}>{msg.text}</Callout>}
    </div>
  )
}

function sampleFor(kind: "business" | "consumer", today: string): { customer: Customer; invoice: Invoice } {
  const customer: Customer = kind === "business"
    ? { id: "preview-b", name: "Corrieburn Coffee", kind, contact: "Kirsty", email: "accounts.corrieburn@example.com" }
    : { id: "preview-c", name: "Fiona Baird", kind, contact: "Fiona", email: "fiona.baird@example.com" }
  const due = addDays(today, 3)
  return { customer, invoice: { id: "preview", number: "INV-PREVIEW", customerId: customer.id, issued: addDays(due, -30), due, total: kind === "business" ? 684000 : 198000, description: `Sample job for ${BUSINESS.short}` } }
}
