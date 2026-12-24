/** Money is always whole pence. Calendar dates are "YYYY-MM-DD" keys; moments are epoch milliseconds. */

export type CustomerKind = "business" | "consumer"

export interface Customer {
  id: string
  name: string
  kind: CustomerKind
  /** First name of the person who pays the bills, used in the greeting. */
  contact: string
  email: string
  area?: string
}

export interface Invoice {
  id: string
  number: string
  customerId: string
  issued: string
  due: string
  /** Gross amount, VAT included, in pence. */
  total: number
  description: string
  po?: string
}

export type StepId = "before" | "due" | "d7" | "d14" | "d30"
export type Tone = "friendly" | "plain" | "firm"

export interface Step {
  id: StepId
  /** Days from the due date: -3 is three days before, 7 is a week late. */
  offset: number
  label: string
  tone: Tone
  enabled: boolean
  subject: string
  body: string
}

export type PauseKind = "dispute" | "promise" | "hold"

export interface Pause {
  id: string
  invoiceId: string
  kind: PauseKind
  at: number
  note: string
  via: "reply" | "staff"
  /** Promise to pay: the date the customer said they'd pay by. */
  until?: string
}

export interface Reminder {
  id: string
  invoiceId: string
  customerId: string
  step: StepId
  to: string
  subject: string
  body: string
  token: string
  /** Amount due when it was sent, in pence. */
  due: number
}

export type PayMethod = "pay_link" | "bank_transfer" | "card_by_phone"

export interface Payment {
  id: string
  invoiceId: string
  amount: number
  method: PayMethod
  /** The reminder whose pay link was used, if any. */
  token?: string
  note?: string
}

export type ReplyIntent = "query" | "promise" | "says_paid" | "other"

export interface Rejected { row: number; reason: string; raw: string }

export type Ev =
  | { t: "import_batch"; at: number; batchId: string; file: string; source: "csv" | "xero" | "quickbooks"; customers: Customer[]; invoices: Invoice[]; rejected: Rejected[]; warnings: string[] }
  | { t: "invoice_raised"; at: number; invoice: Invoice; customer?: Customer }
  | { t: "ladder_saved"; at: number; steps: Step[]; mentionInterest: boolean }
  | { t: "reminder_sent"; at: number; reminder: Reminder }
  | { t: "reminder_skipped"; at: number; invoiceId: string; step: StepId; reason: "past_at_import" | "superseded" | "customer_limit" }
  | { t: "payment_received"; at: number; payment: Payment }
  | { t: "reply_received"; at: number; invoiceId: string; text: string; intent: ReplyIntent; token?: string }
  | { t: "pause_started"; at: number; pause: Pause }
  | { t: "pause_ended"; at: number; pauseId: string; reason: "resolved" | "released" | "promise_lapsed" | "paid"; note?: string }
  | { t: "credit_issued"; at: number; invoiceId: string; amount: number; note: string }

export type EvOf<T extends Ev["t"]> = Extract<Ev, { t: T }>
