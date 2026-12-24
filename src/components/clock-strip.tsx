"use client"

import { Button } from "@blueprintjs/core"
import { upcoming } from "@/engine/engine"
import { DAY, HOUR, whenLabel } from "@/engine/time"
import { useDemo } from "@/lib/demo"

/** The demo clock, on every app page. Time only moves when the visitor presses a button. */
export function ClockStrip() {
  const d = useDemo()
  const s = d.state
  const list = s ? upcoming(s, d.now) : []
  const next = list[0]
  const sameSlot = next ? list.filter((u) => u.sendAt === next.sendAt).length : 0
  return (
    <section aria-label="Demo clock" className="bg-ink text-paper">
      <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
        <span className="flex items-baseline gap-2">
          <span className="font-mono text-[0.8rem] tracking-wider text-notch">DEMO CLOCK<span className="hidden sm:inline"> · GLASGOW</span></span>
          <span className="font-mono text-[1.05rem] font-semibold" data-testid="clock">{whenLabel(d.now)}</span>
        </span>
        <span className="flex flex-wrap gap-2">
          <Button className="clock-btn" variant="outlined" onClick={() => d.moveTo(d.now + HOUR)} disabled={!d.ready}>+1 hour</Button>
          <Button className="clock-btn" variant="outlined" onClick={() => d.moveTo(d.now + DAY)} disabled={!d.ready}>+1 day</Button>
          <Button className="clock-btn" variant="outlined" onClick={() => next && d.moveTo(Math.max(next.sendAt, d.now + 60_000))} disabled={!d.ready || !next}>Next send</Button>
        </span>
        {next && s && (
          <span className="text-[0.92rem] text-paper/85">
            Next: {sameSlot} reminder{sameSlot === 1 ? "" : "s"} at {whenLabel(next.sendAt)}
          </span>
        )}
      </div>
    </section>
  )
}
