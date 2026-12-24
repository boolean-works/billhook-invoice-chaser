"use client"

import { Callout, Card, Spinner, Tag } from "@blueprintjs/core"
import type { ReactNode } from "react"
import { status, type State } from "@/engine/engine"
import { useDemo } from "@/lib/demo"

export function PageHead({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="pb-4 pt-7">
      <p className="mb-2 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">{kicker}</p>
      <h1 className="mb-3 text-[2rem] font-bold leading-tight sm:text-[2.4rem]">{title}</h1>
      {children && <div className="max-w-[72ch] text-[1.03rem] text-ink-2">{children}</div>}
    </div>
  )
}

/** Shown while the sample business builds in the browser, or if it couldn't. */
export function Loading() {
  const d = useDemo()
  if (d.failed) return <Callout intent="danger" role="alert">The sample business couldn&rsquo;t load. Refresh the page to try again.</Callout>
  return <Card className="flex items-center gap-3" role="status"><Spinner size={20} aria-hidden /> Loading the sample business&hellip;</Card>
}

export function Stat({ value, label, note, testId }: { value: ReactNode; label: string; note?: ReactNode; testId?: string }) {
  return (
    <Card className="!p-4">
      <div className="display num text-[1.9rem] font-bold leading-none text-ink" data-testid={testId}>{value}</div>
      <div className="mt-1.5 font-semibold">{label}</div>
      {note && <div className="mt-1 text-[0.9rem] text-ink-2">{note}</div>}
    </Card>
  )
}

const LABEL = { paid: "Paid", paused: "Paused", not_due: "Not due yet", overdue: "Overdue", finished: "Ladder finished" } as const
const INTENT = { paid: "success", paused: "warning", not_due: "none", overdue: "danger", finished: "danger" } as const

export function StatusTag({ s, invoiceId, now }: { s: State; invoiceId: string; now: number }) {
  const st = status(s, invoiceId, now)
  const p = st === "paused" ? [...(s.pausesOf.get(invoiceId) ?? [])].reverse().find((x) => !x.endedAt) : undefined
  const label = p ? (p.kind === "dispute" ? "Paused: query" : p.kind === "promise" ? "Paused: promise" : "Paused: hold") : LABEL[st]
  return <Tag intent={INTENT[st]} minimal={st !== "overdue" && st !== "finished"} round>{label}</Tag>
}

export function KindTag({ kind }: { kind: "business" | "consumer" }) {
  return <Tag minimal round intent={kind === "business" ? "primary" : "none"}>{kind === "business" ? "Business" : "Consumer"}</Tag>
}
