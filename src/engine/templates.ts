import { BUSINESS } from "./business"
import type { Customer, Invoice, Step, StepId } from "./types"
import { dateLabel, daysFrom } from "./time"

export const PLACEHOLDERS = {
  "{contact}": "The customer's first name",
  "{customer}": "The customer's business or full name",
  "{invoice_number}": "Invoice number",
  "{amount_due}": "What's still owed on it",
  "{due_date}": "Its due date",
  "{days_late}": "Days past the due date",
  "{pay_link}": "The pay-now link for this invoice",
  "{bank_details}": "Your bank details",
  "{po}": "The customer's purchase order number, if any",
  "{late_payment_line}": "A neutral line about statutory interest: business customers only, and only if switched on",
  "{sender}": "Who signs the email",
  "{business}": "Your business name",
  "{phone}": "Your phone number",
} as const

const KNOWN = new Set(Object.keys(PLACEHOLDERS))
export const REQUIRED_BODY = ["{invoice_number}", "{amount_due}", "{pay_link}"] as const

/**
 * Wording a reminder may never use. Chasing money is fine; threatening people isn't. Towards consumers, aggressive
 * commercial practices are banned outright (Digital Markets, Competition and Consumers Act 2024, Part 4 Chapter 1),
 * and the same rule applies to business customers here because the point is to get paid and keep them.
 */
const THREATS: [RegExp, string][] = [
  [/\blegal action\b|\bproceedings\b|\bsue\b|\bsuing\b|\bcourt\b|\bsmall claims\b|\bdecree\b|\bCCJ\b/i, "mentions court or legal action"],
  [/\bsolicitors?\b|\blawyers?\b/i, "mentions solicitors"],
  [/\bbailiffs?\b|\bsheriff officers?\b|\benforcement\b/i, "mentions enforcement"],
  [/\bdebt collect\w*|\bcollection agenc\w*|\bdebt recovery\b/i, "mentions debt collectors"],
  [/\bcredit (rating|score|file|reference)s?\b|\bblacklist\w*/i, "threatens their credit record"],
  [/\bfinal (warning|demand|notice)\b|\blast chance\b|\bor else\b|\bno (other )?choice\b|\bconsequences\b/i, "reads as a threat"],
]

/**
 * A reminder is a service message, not marketing, so it needs no marketing consent under PECR, as long as it carries
 * no promotion (ICO, "Identify direct marketing"). Promotional wording turns it into marketing, so it's refused.
 */
const PROMO = /\b(special offer|discount|% off|sale|promo(tion|tional)?|new range|book (your|a) next|refer a friend|newsletter)\b/i

/** Interest is only ever mentioned through {late_payment_line}, which is empty for consumer customers. */
const INTEREST = /\binterest\b|\bcompensation\b|\bstatutory\b|\blate payment act\b/i

/** The same rules applied to a finished email just before it goes out: no threats, and no interest talk to consumers. */
export function checkRendered(subject: string, body: string, kind: "business" | "consumer"): string | null {
  const text = `${subject}\n${body}`
  for (const [re, why] of THREATS) { const m = text.match(re); if (m) return `"${m[0]}" ${why}.` }
  if (kind === "consumer" && INTEREST.test(text)) return "Statutory interest is never mentioned to consumer customers."
  const pm = text.match(PROMO)
  if (pm) return `"${pm[0]}" is marketing; reminders are service messages.`
  if (!/\/pay\/|pay by card|bank transfer/i.test(body)) return "Every reminder needs a way to pay."
  return null
}

export interface Lint { errors: string[]; warnings: string[] }

export function lintStep(step: Pick<Step, "subject" | "body" | "label">): Lint {
  const errors: string[] = [], warnings: string[] = []
  const text = `${step.subject}\n${step.body}`
  if (!step.subject.trim()) errors.push("Add a subject line.")
  for (const p of REQUIRED_BODY) if (!step.body.includes(p)) errors.push(`The email needs ${p}.`)
  for (const m of text.matchAll(/\{[a-z_]+\}/g)) if (!KNOWN.has(m[0])) errors.push(`${m[0]} isn't a placeholder Billhook knows.`)
  for (const [re, why] of THREATS) { const m = text.match(re); if (m) errors.push(`"${m[0]}" ${why}. Reminders stay polite: no threats.`) }
  const pm = text.match(PROMO)
  if (pm) errors.push(`"${pm[0]}" is marketing. Reminders are service messages: keep offers out of them.`)
  const stripped = text.replaceAll("{late_payment_line}", "")
  const im = stripped.match(INTEREST)
  if (im) errors.push(`"${im[0]}": mention interest only through {late_payment_line}, which is left out for consumer customers.`)
  if (/[A-Z]{4,}(\s+[A-Z]{3,}){1,}/.test(text.replace(/\{[a-z_]+\}/g, ""))) warnings.push("Several words in capitals read as shouting.")
  if (/!{2,}/.test(text)) warnings.push("Double exclamation marks read as shouting.")
  if (/\burgent\b/i.test(text)) warnings.push("\"Urgent\" tends to start arguments. Say what you need and by when.")
  if (!step.subject.includes("{invoice_number}")) warnings.push("Put {invoice_number} in the subject so accounts teams can match it.")
  if (step.body.length > 1800) warnings.push("Long reminders get skimmed. Under 1,800 characters is plenty.")
  return { errors: [...new Set(errors)], warnings }
}

export const pounds = (pence: number) => `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export interface RenderInput {
  customer: Customer
  invoice: Invoice
  amountDue: number
  today: string
  payLink: string
  lateLine: string
}

export function render(text: string, x: RenderInput) {
  const late = Math.max(0, daysFrom(x.invoice.due, x.today))
  const values: Record<string, string> = {
    "{contact}": x.customer.contact,
    "{customer}": x.customer.name,
    "{invoice_number}": x.invoice.number,
    "{amount_due}": pounds(x.amountDue),
    "{due_date}": dateLabel(x.invoice.due),
    "{days_late}": String(late),
    "{pay_link}": x.payLink,
    "{bank_details}": BUSINESS.bank,
    "{po}": x.invoice.po ?? "",
    "{late_payment_line}": x.customer.kind === "business" ? x.lateLine : "",
    "{sender}": BUSINESS.sender,
    "{business}": BUSINESS.name,
    "{phone}": BUSINESS.phone,
  }
  return text
    .replace(/\{[a-z_]+\}/g, (m) => values[m] ?? m)
    // An empty {late_payment_line} or {po} mustn't leave a gap.
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

const SIGN = "{sender}\n{business} · {phone}"
const PAY = "Pay by card: {pay_link}\nOr by bank transfer to {bank_details}, quoting {invoice_number}."

export const DEFAULT_STEPS: Step[] = [
  {
    id: "before", offset: -3, label: "3 days before due", tone: "friendly", enabled: true,
    subject: "Invoice {invoice_number} is due on {due_date}",
    body: `Hi {contact},\n\nA quick heads-up that invoice {invoice_number} for {amount_due} is due on {due_date}.\n\n${PAY}\n\nIf it's already in hand, thank you, and please ignore this.\n\n${SIGN}`,
  },
  {
    id: "due", offset: 0, label: "On the due date", tone: "friendly", enabled: true,
    subject: "Invoice {invoice_number} is due today",
    body: `Hi {contact},\n\nInvoice {invoice_number} for {amount_due} is due today.\n\n${PAY}\n\nIf anything on the invoice doesn't look right, just reply and we'll sort it out.\n\n${SIGN}`,
  },
  {
    id: "d7", offset: 7, label: "7 days late", tone: "plain", enabled: true,
    subject: "Invoice {invoice_number}: 7 days overdue",
    body: `Hi {contact},\n\nInvoice {invoice_number} for {amount_due} was due on {due_date} and is still open on our side. Could you let us know when we can expect payment?\n\n${PAY}\n\nIf there's a problem with the invoice, reply and tell us. We'll pause these reminders while we look into it.\n\n${SIGN}`,
  },
  {
    id: "d14", offset: 14, label: "14 days late", tone: "plain", enabled: true,
    subject: "Invoice {invoice_number} is now 14 days overdue",
    body: `Hi {contact},\n\nWe still haven't received payment for invoice {invoice_number} ({amount_due}, due {due_date}). Could you arrange it this week, or reply with a date that works for you?\n\n${PAY}\n\n${SIGN}`,
  },
  {
    id: "d30", offset: 30, label: "30 days late", tone: "firm", enabled: true,
    subject: "Invoice {invoice_number}: 30 days overdue",
    body: `Hi {contact},\n\nInvoice {invoice_number} for {amount_due} is now 30 days past its due date of {due_date}. Please arrange payment within the next 7 days, or call me on {phone} so we can agree a plan that works for you.\n\n{late_payment_line}\n\n${PAY}\n\nWe'd much rather sort this out together.\n\n${SIGN}`,
  },
]

export const STEP_ORDER: StepId[] = ["before", "due", "d7", "d14", "d30"]
export const stepIndex = (id: StepId) => STEP_ORDER.indexOf(id)
