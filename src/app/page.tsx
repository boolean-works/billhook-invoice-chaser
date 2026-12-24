import type { Metadata } from "next"
import Link from "next/link"
import { BUSINESS } from "@/engine/business"
import { pounds } from "@/engine/templates"
import { sample } from "@/lib/sample"

export const metadata: Metadata = { alternates: { canonical: "/" } }

const STEPS = [
  { t: "Import what you're owed", d: "Upload an aged-debtors or invoice export as CSV. Every broken row is listed with its reason before anything goes in. Xero and QuickBooks Online connectors are built too." },
  { t: "A polite reminder ladder", d: "A heads-up three days before the due date, then on the day, then at 7, 14 and 30 days late. Friendly first, firm at the end, never threatening. Templates are yours to edit." },
  { t: "A pay-now link in every email", d: "Each reminder links to a pay page for that invoice and exactly what's left on it. With Stripe switched on, that opens Checkout, and Stripe's signed webhook marks it paid." },
  { t: "Stops when they talk to you", d: "A query, a promise to pay or a \"we've already paid\" pauses that invoice straight away. Promises resume the ladder two days after the date if nothing arrives." },
  { t: "Knows who's a business", d: "For business customers it can work out statutory late-payment interest and the fixed sum. For consumers it never shows or mentions either." },
  { t: "Numbers you can check", d: "Aged debt, days sales outstanding and cash collected, worked out from every payment, with the formula on the page." },
]

const RULES = [
  "Reminders go at 10:00 on working days only: never weekends, never Scottish or UK bank holidays.",
  "One email per customer per day, and never two reminders for the same invoice less than three days apart.",
  "An invoice imported late gets only the most recent step, not the whole ladder at once.",
  "A built-in check refuses templates that mention court, debt collectors, credit records or \"final warnings\", and anything promotional.",
  "When the ladder runs out, it stops emailing and puts the invoice on a \"needs a phone call\" list.",
  "The demo can't email anyone: only @example.com addresses get in, and nothing is sent.",
]

export default function Home() {
  const n = sample()
  return (
    <>
      <section className="border-b border-rule bg-card">
        <div className="wrap grid gap-8 py-12 lg:grid-cols-[1.15fr_1fr] lg:py-16">
          <div className="grid content-start gap-5">
            <p className="m-0 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">Invoice chasing for UK trades and small businesses</p>
            <h1 className="m-0 text-[2.4rem] font-bold leading-[1.08] sm:text-[3.2rem]">Get paid for work you&apos;ve already done.</h1>
            <p className="m-0 max-w-[60ch] text-[1.12rem] text-ink-2">Billhook sends a polite reminder ladder with a pay-now link in every email. It pauses the moment a customer queries an invoice or promises a date, and it shows exactly what&apos;s owed and how late, so the money comes in sooner and the customer stays a customer.</p>
            <div className="flex flex-wrap gap-2">
              <Link href="/demo" className="bp6-button bp6-intent-primary bp6-large" data-btn>Try the demo</Link>
              <Link href="/calculator" className="bp6-button bp6-large bp6-outlined" data-btn>Late payment interest calculator</Link>
            </div>
          </div>
          <div className="grid content-start gap-3 rounded-lg border border-rule bg-paper p-5">
            <p className="m-0 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-ink-2">Sample run · simulated</p>
            <p className="m-0 text-[0.98rem]">Eight weeks of <strong>{BUSINESS.name}</strong>, a fictional Glasgow joinery, using Billhook. Scripted customers pay, query and promise at stated rates; the reminders, pauses and totals are the real engine.</p>
            <dl className="m-0 grid grid-cols-2 gap-3">
              <div><dt className="text-[0.9rem] text-ink-2">Collected</dt><dd className="display num m-0 text-[1.7rem] font-bold">{pounds(n.collected)}</dd></div>
              <div><dt className="text-[0.9rem] text-ink-2">Through pay-now links</dt><dd className="display num m-0 text-[1.7rem] font-bold">{pounds(n.viaLink)}</dd></div>
              <div><dt className="text-[0.9rem] text-ink-2">Reminders sent</dt><dd className="display num m-0 text-[1.7rem] font-bold">{n.reminders}</dd></div>
              <div><dt className="text-[0.9rem] text-ink-2">Paused for a query or promise</dt><dd className="display num m-0 text-[1.7rem] font-bold">{n.queries + n.promises}</dd></div>
            </dl>
            <p className="m-0 text-[0.88rem] text-ink-2">{n.invoices} invoices, {n.reminders} reminders and {n.payments} payments, simulated from 5 Jan to 1 Mar 2027. Not a client result. <Link href="/dashboard">How each number is worked out</Link>.</p>
          </div>
        </div>
      </section>

      <section className="wrap py-12" aria-labelledby="how">
        <h2 id="how" className="mb-6 text-[1.9rem] font-bold">How it works</h2>
        <ol className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.t} className="rounded-lg border border-rule bg-card p-5">
              <p className="m-0 mb-1 font-mono text-[0.85rem] font-semibold text-hazel-dark">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="m-0 mb-1.5 text-[1.2rem] font-bold">{s.t}</h3>
              <p className="m-0 text-ink-2">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-rule bg-card" aria-labelledby="rules">
        <div className="wrap grid gap-6 py-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="rules" className="m-0 mb-3 text-[1.9rem] font-bold">Firm about money, careful with people</h2>
            <p className="m-0 text-ink-2">Late payers are usually busy, not bad. These rules are built in, not settings.</p>
          </div>
          <ul className="m-0 grid gap-2 pl-5">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </section>

      <section className="wrap grid gap-4 py-12 lg:grid-cols-2" aria-label="More">
        <div className="rounded-lg border border-rule bg-card p-5">
          <h2 className="m-0 mb-2 text-[1.35rem] font-bold">What&apos;s real here</h2>
          <p className="m-0 text-ink-2">The reminder rules, pauses, CSV import, interest calculator and every dashboard figure run for real in your browser. Email (Resend), Stripe payments, Xero and QuickBooks sit behind switches that are off in this demo and haven&apos;t been tested against live accounts. <Link href="/how-it-works">Read how it works</Link>.</p>
        </div>
        <div className="rounded-lg border border-rule bg-card p-5">
          <h2 className="m-0 mb-2 text-[1.35rem] font-bold">Not legal advice</h2>
          <p className="m-0 text-ink-2">Billhook works out statutory late-payment interest for business customers from the Act and the Bank of England&apos;s rate, with sources and dates. Construction contracts can have their own payment-notice rules. If a debt is disputed or large, talk to an adviser.</p>
        </div>
      </section>
    </>
  )
}
