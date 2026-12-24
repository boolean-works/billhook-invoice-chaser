import type { Metadata } from "next"
import Link from "next/link"
import { MAX_PROMISE_DAYS, MIN_GAP_DAYS, PROMISE_GRACE_DAYS, SEND_HOUR } from "@/engine/business"
import { DEFAULT_STEPS } from "@/engine/templates"
import { SOURCES } from "@/content/sources"
import { CHECKED } from "@/lib/site"

export const metadata: Metadata = {
  title: "How it works",
  description: "The rules behind Billhook: when each reminder goes, what pauses it, how pay links work, why statutory interest is business-only, the words it refuses, and every source with the date checked.",
  alternates: { canonical: "/how-it-works" },
}

const H2 = "mb-3 mt-10 text-[1.6rem] font-bold"

export default function Page() {
  return (
    <div className="wrap max-w-[60rem]">
      <div className="pb-2 pt-7">
        <p className="mb-2 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">How it works</p>
        <h1 className="mb-3 text-[2rem] font-bold leading-tight sm:text-[2.4rem]">The rules, in plain English.</h1>
        <p className="text-[1.03rem] text-ink-2">Everything below is enforced by the engine, not left to settings. Rules that can change were checked against their source on {CHECKED}; the list is at the bottom. None of this is legal advice.</p>
      </div>

      <h2 className={H2}>The ladder</h2>
      <div className="scroll-x" tabIndex={0} role="region" aria-label="Default reminder ladder">
        <table className="bp6-html-table bp6-compact bp6-html-table-striped w-full">
          <thead><tr><th>Step</th><th>When</th><th>Tone</th><th>Subject</th></tr></thead>
          <tbody>{DEFAULT_STEPS.map((s) => <tr key={s.id}><td>{s.label}</td><td className="num">{s.offset < 0 ? `${-s.offset} days before` : s.offset === 0 ? "Due date" : `${s.offset} days after`}</td><td>{s.tone}</td><td>{s.subject}</td></tr>)}</tbody>
        </table>
      </div>
      <ul className="mt-3 grid gap-1.5 pl-5">
        <li>Reminders go at {String(SEND_HOUR).padStart(2, "0")}:00 London time on working days. Never at weekends, and never on Scottish bank holidays (from GOV.UK&apos;s official feed).</li>
        <li>One email per customer per day. If a customer has two invoices due a reminder on the same day, the second waits for the next working day.</li>
        <li>No invoice gets two reminders less than {MIN_GAP_DAYS} days apart, whatever the ladder says.</li>
        <li>An invoice that arrives already late (imported, or back from a pause) gets only the most recent step that&apos;s come due. The ones it missed are recorded as skipped, not sent in a burst.</li>
        <li>Each step can be switched off, moved, or rewritten on the <Link href="/ladder">ladder page</Link>. The check below runs before anything is saved, and again on the finished email before it&apos;s sent.</li>
        <li>When the last step has gone and it&apos;s still unpaid a week later, Billhook stops emailing and lists the invoice under &ldquo;needs a phone call&rdquo;.</li>
      </ul>

      <h2 className={H2}>What pauses it</h2>
      <ul className="grid gap-1.5 pl-5">
        <li><strong>A query.</strong> If the customer replies questioning the invoice, that invoice&apos;s reminders stop at once and stay stopped until someone resolves it: either the invoice stands, or part of it is credited. Then the ladder carries on for what&apos;s left, no sooner than the next day.</li>
        <li><strong>A promise to pay.</strong> Reminders pause until {PROMISE_GRACE_DAYS} days after the promised date. If the money hasn&apos;t arrived by then, the ladder picks up again. Promises more than {MAX_PROMISE_DAYS} days out are a payment plan, which a person agrees and records as a hold.</li>
        <li><strong>&ldquo;We&apos;ve already paid.&rdquo;</strong> That holds reminders until someone checks the bank and either records the payment or releases the hold.</li>
        <li><strong>Paying.</strong> Paying in full ends the ladder and any pause. A part payment doesn&apos;t: reminders carry on for the rest, showing the new amount.</li>
      </ul>

      <h2 className={H2}>Pay-now links</h2>
      <p>Every reminder links to <code>/pay/&lt;token&gt;</code>, a page for that one invoice showing what&apos;s still owed. In the demo it&apos;s a sandbox: pressing pay records the payment in your browser. With Stripe switched on, the same link creates a fresh Stripe Checkout Session each time it&apos;s opened, for the amount owed at that moment, with the invoice number in its metadata. Stripe&apos;s sessions expire after a day, so a session URL is never pasted into an email. Stripe&apos;s webhook is accepted only with a valid <code>Stripe-Signature</code>, checked against the signing secret and refused if it&apos;s more than five minutes old.</p>

      <h2 className={H2}>Business customers and consumers</h2>
      <ul className="grid gap-1.5 pl-5">
        <li>The Late Payment of Commercial Debts (Interest) Act 1998 only covers sales where both sides are acting in the course of a business. Billhook marks every customer as one or the other.</li>
        <li>For business customers, each invoice shows what could be claimed: simple interest at 8% over the Bank Rate that applies, from the day after the due date, plus the fixed £40, £70 or £100. The <Link href="/calculator">calculator</Link> does the same for any amount.</li>
        <li>For consumers, Billhook never works out, shows or mentions interest or fixed sums. Customers imported with no type are treated as consumers until someone marks them as a business.</li>
        <li>Reminders only mention interest through one placeholder, <code>{"{late_payment_line}"}</code>. It&apos;s off by default; when switched on it adds one neutral sentence, and only for business customers. For a consumer it&apos;s blank, whatever the setting.</li>
        <li>Billhook never adds interest to an invoice or a reminder by itself.</li>
      </ul>

      <h2 className={H2}>The tone check</h2>
      <p>A template, or a finished email, is refused if it:</p>
      <ul className="grid gap-1.5 pl-5">
        <li>mentions court, legal action, proceedings, decrees or CCJs, solicitors, bailiffs, sheriff officers or enforcement;</li>
        <li>mentions debt collectors, collection agencies or debt recovery, or threatens a credit rating or a blacklist;</li>
        <li>uses &ldquo;final warning&rdquo;, &ldquo;last chance&rdquo;, &ldquo;or else&rdquo;, &ldquo;no choice&rdquo; or &ldquo;consequences&rdquo;;</li>
        <li>has no pay-now link, invoice number or amount;</li>
        <li>mentions interest anywhere but <code>{"{late_payment_line}"}</code>;</li>
        <li>includes anything promotional, such as offers, discounts or a sale. A reminder is a service message, which needs no marketing consent under PECR only while it stays free of marketing.</li>
      </ul>
      <p>It warns on shouting (capitals, double exclamation marks), on &ldquo;urgent&rdquo;, and on subjects without the invoice number.</p>

      <h2 className={H2}>Construction contracts (not legal advice)</h2>
      <p>A joiner&apos;s or shopfitter&apos;s invoice to another business is often under a construction contract, which has its own payment rules under the Housing Grants, Construction and Regeneration Act 1996: a due date, a final date for payment, payment notices, and a pay less notice if the customer means to pay less (in Scotland, at least 7 days before the final date). Work on a home the customer lives in is excluded. Billhook chases the date you give it; it doesn&apos;t issue or check those notices. If a customer disputes a construction payment, take advice.</p>

      <h2 className={H2}>What&apos;s real, and what&apos;s switched off</h2>
      <div className="scroll-x" tabIndex={0} role="region" aria-label="Adapters">
        <table className="bp6-html-table bp6-compact bp6-html-table-striped w-full">
          <thead><tr><th>Part</th><th>In this demo</th></tr></thead>
          <tbody>
            <tr><td>Reminder rules, pauses, import, interest, dashboard</td><td>Real, running in your browser on the sample data</td></tr>
            <tr><td>Sending email (Resend)</td><td>Built, switched off, unverified. Even when on: admin token required, and only to verified addresses</td></tr>
            <tr><td>Stripe Checkout and webhook</td><td>Built, switched off, unverified. The signature check is tested against Stripe&apos;s own library</td></tr>
            <tr><td>Xero and QuickBooks Online</td><td>Built, switched off, unverified. Read-only: they fetch unpaid invoices and hand back a CSV; nothing is stored</td></tr>
            <tr><td>Database, logins, a real scheduler</td><td>Not built. The demo keeps its state in your browser and moves time only when you press the clock</td></tr>
          </tbody>
        </table>
      </div>

      <h2 className={H2} id="sources">Sources (checked {CHECKED})</h2>
      <ol className="grid gap-3 pl-5">
        {SOURCES.map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noopener">{s.title}</a>
            <p className="m-0 text-[0.95rem]">{s.supports}</p>
            <p className="m-0 text-[0.88rem] text-ink-2">{s.read}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
