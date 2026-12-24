"use client"

import { Button, Callout, Card, FileInput, FormGroup, HTMLSelect, HTMLTable, Tag } from "@blueprintjs/core"
import Link from "next/link"
import { useState } from "react"
import { autoMap, FIELDS, parseCsv, validate, type Mapping } from "@/engine/csv"
import { importBatch } from "@/engine/engine"
import { stampLabel, todayKey } from "@/engine/time"
import { Loading, PageHead } from "@/components/ui"
import { useDemo } from "@/lib/demo"
import { plural, pounds } from "@/lib/format"

const MAX_BYTES = 2_000_000, MAX_ROWS = 5000

export function ImportClient() {
  const d = useDemo()
  const s = d.state
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null)
  const [map, setMap] = useState<Mapping | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const load = (name: string, text: string) => {
    const rows = parseCsv(text)
    if (rows.length < 2) return setNote({ ok: false, text: "That file has no data rows." })
    if (rows.length > MAX_ROWS + 1) return setNote({ ok: false, text: `The demo takes up to ${MAX_ROWS.toLocaleString("en-GB")} rows at a time.` })
    setFile({ name, rows }); setMap(autoMap(rows[0])); setNote(null)
  }
  const pick = async (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_BYTES) return setNote({ ok: false, text: "The demo takes files up to 2 MB." })
    load(f.name, await f.text())
  }
  const sample = async () => {
    const r = await fetch("/sample-invoices.csv")
    if (!r.ok) return setNote({ ok: false, text: "The sample file didn't load. Try again." })
    load("sample-invoices.csv", await r.text())
  }
  const check = s && file && map ? validate(file.rows.slice(1), map, { today: todayKey(d.now), demo: true, existing: s.customers }) : null
  const missing = map ? FIELDS.filter((f) => f.required && map[f.key] < 0) : []
  const go = () => {
    if (!file || !map) return
    const r = d.act((st, now, ids) => {
      const res = validate(file.rows.slice(1), map, { today: todayKey(now), demo: true, existing: st.customers })
      return importBatch(st, { file: file.name, source: "csv", customers: res.customers, invoices: res.invoices, rejected: res.rejected, warnings: res.warnings }, now, ids)
    })
    if (!r.ok) return setNote({ ok: false, text: r.error })
    const ev = r.events[0]
    const n = ev && ev.t === "import_batch" ? ev.invoices.length : 0
    setNote({ ok: true, text: `Imported ${file.name}: ${plural(n, "open invoice")}. ${check?.rejected.length ? `${plural(check.rejected.length, "row")} stayed out, listed below with reasons.` : ""}` })
    setFile(null); setMap(null)
  }
  const headers = file?.rows[0] ?? []
  const first = file?.rows[1] ?? []

  return (
    <>
      <PageHead kicker="Import" title="Bring in what you're owed.">
        <p>Load an aged-debtors or invoice export as CSV, match its columns, and see every row that fails, with the reason, before anything is imported. The file is read in this browser and never uploaded. In the demo, only @example.com addresses get through, so nobody real can be emailed.</p>
      </PageHead>
      {!s ? <Loading /> : (
        <div className="grid gap-6">
          {note && <Callout intent={note.ok ? "success" : "danger"} role={note.ok ? "status" : "alert"}>{note.text}{note.ok && <> <Link href="/invoices">See the invoices</Link>.</>}</Callout>}

          <Card className="grid gap-3" aria-labelledby="step1">
            <h2 id="step1" className="m-0 text-[1.3rem] font-bold">1. Choose a file</h2>
            <div className="flex flex-wrap items-end gap-3">
              <FormGroup label="CSV file" labelFor="csv" className="!mb-0 min-w-[16rem] flex-1">
                <FileInput fill large inputProps={{ id: "csv", accept: ".csv,text/csv" }} text={file?.name ?? "Choose a CSV file…"} buttonText="Browse" onInputChange={(e) => pick((e.target as HTMLInputElement).files?.[0])} />
              </FormGroup>
              <Button size="large" variant="outlined" onClick={sample}>Use the sample file</Button>
            </div>
            <p className="m-0 text-[0.95rem] text-ink-2">The <a href="/sample-invoices.csv">sample file</a> has 16 rows, five broken on purpose, with headers in another program&apos;s style.</p>
          </Card>

          <Card className="grid gap-2" aria-labelledby="connect">
            <h2 id="connect" className="m-0 text-[1.3rem] font-bold">Or connect your accounts</h2>
            <p className="m-0 text-[0.95rem] text-ink-2">The Xero and QuickBooks Online connectors read unpaid sales invoices over OAuth. They&apos;re built, but switched off here: each needs its own developer app and keys, and neither has been tested against a live account yet.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="large" disabled>Connect Xero (switched off)</Button>
              <Button size="large" disabled>Connect QuickBooks (switched off)</Button>
            </div>
          </Card>

          {file && map && check && (
            <>
              <Card className="grid gap-3" aria-labelledby="step2">
                <h2 id="step2" className="m-0 text-[1.3rem] font-bold">2. Match the columns</h2>
                <p className="m-0 text-[0.95rem] text-ink-2">Matched automatically where the header was recognised. Fields marked * are required.</p>
                <div className="scroll-x" tabIndex={0} role="region" aria-label="Column mapping">
                  <HTMLTable className="w-full" compact>
                    <thead><tr><th>Billhook field</th><th>Column in {file.name}</th><th>First row</th></tr></thead>
                    <tbody>
                      {FIELDS.map((f) => (
                        <tr key={f.key}>
                          <td className="font-semibold"><label htmlFor={`map-${f.key}`}>{f.label}{f.required && " *"}</label></td>
                          <td className="min-w-[12rem]"><HTMLSelect id={`map-${f.key}`} fill value={map[f.key]} onChange={(e) => setMap({ ...map, [f.key]: +e.target.value })}><option value={-1}>Not in this file</option>{headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</HTMLSelect></td>
                          <td className="max-w-[14rem] truncate text-[0.9rem]">{map[f.key] >= 0 ? first[map[f.key]] : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </HTMLTable>
                </div>
              </Card>

              <Card className="grid gap-3" aria-labelledby="step3">
                <h2 id="step3" className="m-0 text-[1.3rem] font-bold">3. Check, then import</h2>
                {missing.length > 0 && <Callout intent="danger" role="alert">Match the required fields first: {missing.map((f) => f.label).join(", ")}.</Callout>}
                <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
                  <li><div className="display num text-[1.7rem] font-bold">{file.rows.length - 1}</div><div className="text-[0.9rem] font-semibold">rows</div></li>
                  <li><div className="display num text-[1.7rem] font-bold" data-testid="import-invoices">{check.invoices.length}</div><div className="text-[0.9rem] font-semibold">open invoices</div></li>
                  <li><div className="display num text-[1.7rem] font-bold">{pounds(check.invoices.reduce((a, i) => a + i.total, 0))}</div><div className="text-[0.9rem] font-semibold">owed</div></li>
                  <li><div className="display num text-[1.7rem] font-bold" data-testid="import-rejected">{check.rejected.length}</div><div className="text-[0.9rem] font-semibold">rows rejected</div></li>
                </ul>
                {check.warnings.map((w, i) => <Callout key={i} intent="warning" compact>{w}</Callout>)}
                {check.rejected.length > 0 && (
                  <div className="scroll-x" tabIndex={0} role="region" aria-label="Rejected rows">
                    <HTMLTable className="w-full" compact>
                      <thead><tr><th>Row</th><th>Why it stays out</th></tr></thead>
                      <tbody>{check.rejected.map((r) => <tr key={r.row}><td className="num">{r.row}</td><td>{r.reason}</td></tr>)}</tbody>
                    </HTMLTable>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button intent="primary" size="large" onClick={go} disabled={!check.invoices.length || missing.length > 0}>Import {plural(check.invoices.length, "invoice")}</Button>
                  <span className="text-[0.95rem] text-ink-2">Rejected rows stay listed below after import, so they can be fixed at the source.</span>
                </div>
              </Card>
            </>
          )}

          <section aria-labelledby="past" className="grid gap-3">
            <h2 id="past" className="m-0 text-[1.3rem] font-bold">Past imports</h2>
            {[...s.batches].reverse().map((b) => (
              <details key={b.batchId} className="rounded-md border border-rule bg-card p-3">
                <summary className="min-h-11 cursor-pointer content-center font-semibold">{b.file} · {stampLabel(b.at)} · {plural(b.invoices, "invoice")}, {b.rejected.length} rejected {b.source !== "csv" && <Tag minimal>{b.source}</Tag>}</summary>
                {b.warnings.map((w, i) => <p key={i} className="m-0 mt-2 text-[0.95rem] text-ink-2">{w}</p>)}
                {b.rejected.length ? <ul className="mt-2 grid gap-1 text-[0.95rem]">{b.rejected.map((r) => <li key={r.row}><strong>Row {r.row}:</strong> {r.reason}</li>)}</ul> : <p className="m-0 mt-2 text-[0.95rem] text-ink-2">No rows rejected.</p>}
              </details>
            ))}
          </section>
        </div>
      )}
    </>
  )
}
