"use client"

import { Callout, Card, HTMLTable, Tag } from "@blueprintjs/core"
import { HISTORY_START, RESPONSE_DAYS } from "@/engine/business"
import type { State } from "@/engine/engine"
import { RATES } from "@/engine/seed"
import { afterReminder, aged, dso, DSO_DAYS, pauses, pct, timeToPay, weekly } from "@/engine/stats"
import { dateLabel, DAY, stampLabel, todayKey } from "@/engine/time"
import { Loading, PageHead, Stat } from "@/components/ui"
import { useDemo } from "@/lib/demo"
import { plural, pounds } from "@/lib/format"

export function Dashboard() {
  const d = useDemo()
  return (
    <>
      <PageHead kicker="Dashboard" title="What's owed, and how fast it comes in.">
        <p>Every number below is worked out from the invoices, reminders and payments in the log, with the formula beside it. The eight weeks behind it are simulated: scripted customers paying, querying and promising at stated rates (at the bottom of the page), run through the real engine.</p>
      </PageHead>
      {!d.state ? <Loading /> : <Body s={d.state} now={d.now} />}
    </>
  )
}

function Body({ s, now }: { s: State; now: number }) {
  const a = aged(s, now)
  const ds = dso(s, now)
  const ds4 = dso(s, now - 28 * DAY)
  const w = weekly(s, now, 8)
  // Totals run from the opening import (5 Jan), the same window as the landing page's sample card.
  const since = HISTORY_START
  const ar = afterReminder(s, since, now)
  const tp = timeToPay(s, since, now)
  const p = pauses(s, now)
  const max = Math.max(...w.map((x) => x.cash), 1)
  const maxBucket = Math.max(...a.rows.map((r) => r.amount), 1)
  return (
    <div className="grid gap-7">
      <Callout intent="warning" compact>Simulated sample data, plus anything you&apos;ve done in this browser. Not a client result.</Callout>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={pounds(a.total)} label="Owed now" note={`${pounds(a.overdue)} of it overdue`} testId="owed-now" />
        <Stat value={`${Math.round(ds.days)} days`} label="Days sales outstanding" note={`Four weeks ago: ${Math.round(ds4.days)} days`} testId="dso" />
        <Stat value={pounds(ar.total)} label="Collected since 5 Jan" note={`${pounds(ar.viaLink)} through pay-now links`} testId="collected" />
        <Stat value={tp.count ? `${tp.medianLate > 0 ? `${tp.medianLate} days late` : "On time"}` : "–"} label="Median payment" note={`${plural(tp.count, "invoice")} paid in full, ${tp.onTime} on or before the due date`} />
      </div>

      <section aria-labelledby="aged">
        <h2 id="aged" className="mb-2 text-[1.45rem] font-bold">Aged debt</h2>
        <Card className="!p-0">
          <div className="scroll-x" tabIndex={0} role="region" aria-label="Aged debt table">
            <HTMLTable className="w-full" compact>
              <thead><tr><th>How late</th><th className="text-right">Invoices</th><th className="text-right">Owed</th><th className="w-2/5"><span className="sr-only">Share</span></th></tr></thead>
              <tbody>
                {a.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.label}</td>
                    <td className="num text-right">{r.count}</td>
                    <td className="num text-right">{pounds(r.amount)}</td>
                    <td aria-hidden><div className="h-3 rounded-sm" style={{ width: `${(r.amount / maxBucket) * 100}%`, background: r.id === "current" ? "#2b6a4d" : r.id === "1-30" ? "#c9a46a" : "#a3311f" }} /></td>
                  </tr>
                ))}
                <tr className="font-semibold"><td>Total</td><td className="num text-right">{a.rows.reduce((x, r) => x + r.count, 0)}</td><td className="num text-right">{pounds(a.total)}</td><td /></tr>
              </tbody>
            </HTMLTable>
          </div>
        </Card>
      </section>

      <section aria-labelledby="weekly">
        <h2 id="weekly" className="mb-2 text-[1.45rem] font-bold">Cash in, week by week</h2>
        <Card className="grid gap-3">
          <svg viewBox="0 0 800 200" className="h-auto w-full" aria-hidden="true">
            {w.map((x, i) => {
              const h = (x.cash / max) * 160, hl = (x.viaLink / max) * 160
              return (
                <g key={x.start} transform={`translate(${i * 100 + 18},0)`}>
                  <rect x="0" y={180 - h} width="64" height={h} fill="#c9a46a" rx="3" />
                  <rect x="0" y={180 - hl} width="64" height={hl} fill="#7b4a1f" rx="3" />
                  <text x="32" y="196" textAnchor="middle" fontSize="13" fill="#46524c">{dateLabel(x.start).replace(/ \d{4}$/, "")}</text>
                </g>
              )
            })}
          </svg>
          <p className="m-0 flex flex-wrap gap-4 text-[0.9rem] text-ink-2"><span><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-hazel align-middle" />Through pay-now links</span><span><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-notch align-middle" />Bank transfer and card by phone</span></p>
          <div className="scroll-x" tabIndex={0} role="region" aria-label="Cash by week">
            <HTMLTable className="w-full" compact striped>
              <thead><tr><th>Week starting</th><th className="text-right">Reminders sent</th><th className="text-right">Cash in</th><th className="text-right">Through pay links</th></tr></thead>
              <tbody>{w.map((x) => <tr key={x.start}><td>{dateLabel(x.start)}</td><td className="num text-right">{x.reminders}</td><td className="num text-right">{pounds(x.cash)}</td><td className="num text-right">{pounds(x.viaLink)}</td></tr>)}</tbody>
            </HTMLTable>
          </div>
        </Card>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="grid gap-2">
          <h2 className="m-0 text-[1.25rem] font-bold">After a reminder</h2>
          <p className="m-0">{pounds(ar.viaLink)} of {pounds(ar.total)} collected ({ar.total ? pct(ar.viaLink / ar.total) : "0%"}) came through a reminder&apos;s own pay-now link. That&apos;s the part a reminder clearly earned.</p>
          <p className="m-0 text-[0.95rem] text-ink-2">{pounds(ar.within)} landed within {RESPONSE_DAYS} days of a reminder for the same invoice, but some of those would have been paid anyway, so it isn&apos;t counted as the reminders&apos; doing.</p>
        </Card>
        <Card className="grid gap-2">
          <h2 className="m-0 text-[1.25rem] font-bold">Queries and promises</h2>
          <p className="m-0">{plural(p.disputes, "query", "queries")} raised, {p.openDisputes.length} still open. {plural(p.promisesMade, "promise")} to pay: {p.promisesKept} kept, {p.promisesBroken} not kept, {p.promisesPending} still to come.</p>
          <p className="m-0 text-[0.95rem] text-ink-2">Each one paused that invoice&apos;s reminders the moment it came in.</p>
        </Card>
      </div>

      <section aria-labelledby="how" className="grid gap-2">
        <h2 id="how" className="m-0 text-[1.45rem] font-bold">How these are worked out</h2>
        <ul className="m-0 grid gap-1.5 pl-5">
          <li><strong>Owed</strong>: invoice totals, minus payments and credits, for every invoice Billhook knows about, as of {stampLabel(now)}.</li>
          <li><strong>Aged debt</strong>: what&apos;s owed, grouped by days past the due date on {dateLabel(todayKey(now))}.</li>
          <li><strong>Days sales outstanding</strong>: owed ÷ invoiced in the last {DSO_DAYS} days × {DSO_DAYS}. Now: {pounds(ds.owed)} ÷ {pounds(ds.sales)} × {DSO_DAYS} = {Math.round(ds.days)}. {DSO_DAYS} days, because Billhook has every invoice only from the day it was switched on ({dateLabel(todayKey(HISTORY_START))}).</li>
          <li><strong>Collected</strong>: every payment recorded since {dateLabel(todayKey(HISTORY_START))}, up to {stampLabel(now)}.</li>
          <li><strong>Median payment</strong>: invoices paid in full since {dateLabel(todayKey(HISTORY_START))}, the middle value of (date of final payment − due date).</li>
          <li><strong>Through pay-now links</strong>: payments made from a reminder&apos;s own link, matched by the link&apos;s token.</li>
        </ul>
        <details className="rounded-md border border-rule bg-card p-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">The simulation&apos;s rates</summary>
          <ul className="m-0 mt-2 grid gap-1 pl-5 text-[0.95rem]">
            <li>Chance a customer pays 0 to 4 days after a reminder: prompt payers {pct(RATES.respond.prompt)}, steady {pct(RATES.respond.steady)}, slow {pct(RATES.respond.slow)}, habitual queriers {pct(RATES.respond.disputer)}, habitual promisers {pct(RATES.respond.promiser)}. The 30-day reminder adds 15 points; the before-due heads-up takes 20 off.</li>
            <li>Of those, {pct(RATES.viaLink)} pay through the link; the rest by bank transfer.</li>
            <li>Chance of a promise instead: {pct(RATES.promise.steady)} for most customers, {pct(RATES.promise.promiser)} for habitual promisers. {pct(RATES.keep)} of promises are kept.</li>
            <li>Habitual queriers question an invoice at an overdue reminder {pct(RATES.query)} of the time (once each); half of those queries end in a 10% credit.</li>
            <li>Without reminders, each customer still pays at their own pace: prompt payers around the due date, slow payers 25 to 75 days late.</li>
          </ul>
          <p className="m-0 mt-2 text-[0.95rem] text-ink-2">These are assumptions, not measurements. Change them and the totals change; the rules that decide who gets which reminder, and when, don&apos;t. <Tag minimal>Seeded, so the same every time</Tag></p>
        </details>
      </section>
    </div>
  )
}
