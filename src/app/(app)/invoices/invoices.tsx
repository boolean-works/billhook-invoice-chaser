"use client"

import { Button, Callout, Card, FormGroup, HTMLSelect, HTMLTable, InputGroup, Tag } from "@blueprintjs/core"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { activePause, amountDue, hold, openDispute, pay, recordPromise, release, resolveDispute, status, upcoming, type State } from "@/engine/engine"
import { addDays, dateLabel, daysFrom, stampLabel, todayKey, whenLabel } from "@/engine/time"
import type { PayMethod } from "@/engine/types"
import { parseMoney } from "@/engine/csv"
import { InterestPanel } from "@/components/interest"
import { KindTag, Loading, StatusTag } from "@/components/ui"
import { useDemo } from "@/lib/demo"
import { pounds, STEP_LABEL } from "@/lib/format"

const FILTERS = [
  { id: "open", label: "All open" },
  { id: "overdue", label: "Overdue" },
  { id: "paused", label: "Paused" },
  { id: "not_due", label: "Not due yet" },
  { id: "paid", label: "Paid" },
  { id: "all", label: "Everything" },
] as const

export function Invoices() {
  const d = useDemo()
  if (!d.state) return <Loading />
  return <Body s={d.state} now={d.now} />
}

function Body({ s, now }: { s: State; now: number }) {
  const params = useSearchParams()
  const router = useRouter()
  const selected = params.get("i")
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("open")
  const [q, setQ] = useState("")
  const detail = useRef<HTMLDivElement>(null)
  useEffect(() => { if (selected) detail.current?.scrollIntoView({ block: "start" }) }, [selected])

  const rows = [...s.invoices.values()].filter((inv) => {
    const st = status(s, inv.id, now)
    const known = (s.addedAt.get(inv.id) ?? Infinity) <= now
    if (!known) return false
    if (q && !`${s.customers.get(inv.customerId)!.name} ${inv.number}`.toLowerCase().includes(q.toLowerCase())) return false
    if (filter === "all") return true
    if (filter === "open") return st !== "paid"
    if (filter === "overdue") return st === "overdue" || st === "finished"
    return st === filter
  }).sort((a, b) => daysFrom(b.due, a.due) || a.number.localeCompare(b.number))

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <FormGroup label="Show" labelFor="filter" className="!mb-0">
          <HTMLSelect id="filter" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} options={FILTERS.map((f) => ({ value: f.id, label: f.label }))} />
        </FormGroup>
        <FormGroup label="Find a customer or invoice" labelFor="q" className="!mb-0 min-w-0 flex-1">
          <InputGroup id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Fenwick Row or INV-2150" />
        </FormGroup>
      </div>
      <Card className="!p-0">
        <div className="scroll-x" tabIndex={0} role="region" aria-label="Invoices">
          <HTMLTable className="w-full" compact striped interactive>
            <thead><tr><th>Invoice</th><th>Customer</th><th>Due</th><th className="text-right">Owed</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((inv) => {
                const c = s.customers.get(inv.customerId)!
                const late = daysFrom(inv.due, todayKey(now))
                return (
                  <tr key={inv.id} aria-selected={selected === inv.id} className={selected === inv.id ? "!bg-hazel-soft" : ""}>
                    <td><button type="button" className="min-h-11 text-left font-mono font-semibold text-hazel-dark underline underline-offset-2" onClick={() => router.replace(`/invoices?i=${inv.id}`, { scroll: false })}>{inv.number}</button></td>
                    <td>{c.name}{c.kind === "consumer" && <> <KindTag kind="consumer" /></>}</td>
                    <td className="whitespace-nowrap">{dateLabel(inv.due)}{late > 0 && amountDue(s, inv.id) > 0 && <><br /><span className="text-[0.85rem] text-brick">{late} days late</span></>}</td>
                    <td className="num text-right">{pounds(amountDue(s, inv.id))}</td>
                    <td><StatusTag s={s} invoiceId={inv.id} now={now} /></td>
                  </tr>
                )
              })}
              {rows.length === 0 && <tr><td colSpan={5}>No invoices match.</td></tr>}
            </tbody>
          </HTMLTable>
        </div>
      </Card>
      <div ref={detail} id="invoice-detail" className="scroll-mt-4">
        {selected && s.invoices.has(selected) && <Detail s={s} now={now} id={selected} />}
      </div>
    </div>
  )
}

function Detail({ s, now, id }: { s: State; now: number; id: string }) {
  const d = useDemo()
  const inv = s.invoices.get(id)!
  const c = s.customers.get(inv.customerId)!
  const owed = amountDue(s, id)
  const pause = activePause(s, id)
  const next = upcoming(s, now).find((u) => u.invoiceId === id)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [action, setAction] = useState<"" | "pay" | "promise" | "query" | "hold" | "resolve">("")
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState<PayMethod>("bank_transfer")
  const [until, setUntil] = useState(addDays(todayKey(now), 7))
  const [note, setNote] = useState("")

  const run = (f: Parameters<typeof d.act>[0], ok: string) => {
    const res = d.act(f)
    setMsg(res.ok ? { ok: true, text: ok } : { ok: false, text: res.error })
    if (res.ok) { setAction(""); setNote(""); setAmount("") }
  }

  const timeline = [
    { at: s.addedAt.get(id)!, text: s.batches.some((b) => b.at === s.addedAt.get(id)) ? "Imported from the aged debtors CSV" : "Raised and added to Billhook" },
    ...(s.sentOf.get(id) ?? []).map((r) => ({ at: r.at, text: `Reminder sent: ${STEP_LABEL[r.step]} (${pounds(r.due)} owed)` })),
    ...s.skipped.filter((x) => x.invoiceId === id).map((x) => ({ at: x.at, text: `Skipped: ${STEP_LABEL[x.step]} (a later step was already due)` })),
    ...s.replies.filter((x) => x.invoiceId === id).map((x) => ({ at: x.at, text: `${c.contact} replied: "${x.text}"` })),
    ...(s.pausesOf.get(id) ?? []).flatMap((p) => [
      { at: p.at, text: `Paused (${p.kind === "dispute" ? "query" : p.kind === "promise" ? `promise to pay by ${dateLabel(p.until!)}` : "hold"}${p.via === "reply" ? ", from their reply" : ""})` },
      ...(p.endedAt ? [{ at: p.endedAt, text: `Pause ended: ${p.endReason === "paid" ? "paid" : p.endReason === "promise_lapsed" ? "promise not kept, ladder resumed" : p.endReason === "resolved" ? "query resolved" : "released"}${p.endNote ? ` (${p.endNote})` : ""}` }] : []),
    ]),
    ...(s.paymentsOf.get(id) ?? []).map((p) => ({ at: p.at, text: `Payment ${pounds(p.amount)} ${p.method === "pay_link" ? "through the pay-now link" : p.method === "card_by_phone" ? "by card over the phone" : "by bank transfer"}` })),
    ...(s.creditsOf.get(id) ?? []).map((x) => ({ at: x.at, text: `Credit ${pounds(x.amount)}: ${x.note}` })),
  ].filter((x) => x.at <= now).sort((a, b) => a.at - b.at)

  return (
    <Card className="grid gap-4" aria-labelledby="detail-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="detail-title" className="m-0 text-[1.6rem] font-bold"><span className="font-mono">{inv.number}</span> · {c.name}</h2>
          <p className="m-0 text-ink-2">{inv.description}{inv.po ? ` · PO ${inv.po}` : ""}</p>
        </div>
        <div className="flex gap-1.5"><KindTag kind={c.kind} /><StatusTag s={s} invoiceId={id} now={now} /></div>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><dt className="text-[0.85rem] text-ink-2">Issued</dt><dd className="m-0 font-semibold">{dateLabel(inv.issued)}</dd></div>
        <div><dt className="text-[0.85rem] text-ink-2">Due</dt><dd className="m-0 font-semibold">{dateLabel(inv.due)}</dd></div>
        <div><dt className="text-[0.85rem] text-ink-2">Invoice total</dt><dd className="num m-0 font-semibold">{pounds(inv.total)}</dd></div>
        <div><dt className="text-[0.85rem] text-ink-2">Still owed</dt><dd className="num m-0 font-semibold" data-testid="detail-owed">{pounds(owed)}</dd></div>
      </dl>
      {owed > 0 && (
        <p className="m-0">{pause ? <>Reminders are <strong>paused</strong>: {pause.note}</> : next ? <>Next reminder: <strong>{STEP_LABEL[next.step]}</strong>, {whenLabel(next.sendAt)}.</> : <>The ladder has finished. Give {c.contact} a call.</>}</p>
      )}

      {owed > 0 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <Button intent="success" onClick={() => { setAction("pay"); setAmount((owed / 100).toFixed(2)) }} active={action === "pay"}>Record a payment</Button>
            {!pause && <Button variant="outlined" onClick={() => setAction("promise")} active={action === "promise"}>Record a promise</Button>}
            {!pause && <Button variant="outlined" onClick={() => setAction("query")} active={action === "query"}>Log a query</Button>}
            {!pause && <Button variant="outlined" onClick={() => setAction("hold")} active={action === "hold"}>Hold reminders</Button>}
            {pause?.kind === "dispute" && <Button intent="primary" onClick={() => { setAction("resolve"); setAmount("0") }} active={action === "resolve"}>Resolve the query</Button>}
            {pause && pause.kind !== "dispute" && <Button variant="outlined" onClick={() => run((st, t) => release(st, id, "Released by the office", t), "Released: the ladder carries on.")}>Release the pause</Button>}
          </div>
          {action === "pay" && (
            <div className="flex flex-wrap items-end gap-3">
              <FormGroup label="Amount (£)" labelFor="amt" className="!mb-0"><InputGroup id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></FormGroup>
              <FormGroup label="How" labelFor="method" className="!mb-0"><HTMLSelect id="method" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)} options={[{ value: "bank_transfer", label: "Bank transfer" }, { value: "card_by_phone", label: "Card over the phone" }]} /></FormGroup>
              <Button intent="success" onClick={() => { const p = parseMoney(amount); run((st, t, ids) => pay(st, { invoiceId: id, amount: p ?? -1, method }, t, ids), p === owed ? "Paid in full. The ladder has stopped." : "Part payment recorded. Reminders carry on for the rest.") }}>Save payment</Button>
            </div>
          )}
          {action === "promise" && (
            <div className="flex flex-wrap items-end gap-3">
              <FormGroup label="Promised to pay by" labelFor="until" className="!mb-0"><InputGroup id="until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></FormGroup>
              <Button intent="primary" onClick={() => run((st, t, ids) => recordPromise(st, id, until, note, t, ids), `Promise recorded: no reminders until two days after ${dateLabel(until)}.`)}>Save promise</Button>
            </div>
          )}
          {(action === "query" || action === "hold") && (
            <div className="flex flex-wrap items-end gap-3">
              <FormGroup label={action === "query" ? "What are they querying?" : "Why hold?"} labelFor="note" className="!mb-0 min-w-0 flex-1"><InputGroup id="note" value={note} onChange={(e) => setNote(e.target.value)} /></FormGroup>
              <Button intent="primary" onClick={() => run((st, t, ids) => action === "query" ? openDispute(st, id, note, t, ids) : hold(st, id, note, t, ids), "Paused: no reminders until it's sorted.")}>Pause reminders</Button>
            </div>
          )}
          {action === "resolve" && (
            <div className="flex flex-wrap items-end gap-3">
              <FormGroup label="Credit to give (£)" labelFor="credit" helperText="£0 if the invoice stands" className="!mb-0"><InputGroup id="credit" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></FormGroup>
              <FormGroup label="Note" labelFor="rnote" className="!mb-0 min-w-0 flex-1"><InputGroup id="rnote" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Cable tray fitted, invoice stands" /></FormGroup>
              <Button intent="primary" onClick={() => { const p = parseMoney(amount || "0"); run((st, t) => resolveDispute(st, id, p ?? -1, note, t), "Resolved: the ladder resumes for what's left.") }}>Resolve</Button>
            </div>
          )}
        </div>
      )}
      {msg && <Callout intent={msg.ok ? "success" : "danger"} role={msg.ok ? "status" : "alert"}>{msg.text}</Callout>}

      <InterestPanel invoice={inv} customer={c} owed={owed} today={todayKey(now)} />

      <section aria-labelledby="history">
        <h3 id="history" className="mb-2 text-[1.2rem] font-bold">History</h3>
        <ol className="m-0 grid list-none gap-2 p-0">
          {timeline.map((x, i) => (
            <li key={i} className="flex flex-col gap-0.5 border-l-2 border-notch pl-3 sm:flex-row sm:gap-3">
              <span className="shrink-0 font-mono text-[0.85rem] text-ink-2 sm:w-40">{stampLabel(x.at)}</span>
              <span>{x.text}</span>
            </li>
          ))}
        </ol>
        {timeline.length === 0 && <Tag minimal>No history yet</Tag>}
      </section>
    </Card>
  )
}
