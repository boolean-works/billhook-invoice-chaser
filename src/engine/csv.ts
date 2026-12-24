import { isValidKey, keyOf, daysFrom } from "./time"
import type { Customer, CustomerKind, Invoice, Rejected } from "./types"

/**
 * CSV import: parse, match columns, validate. Rows that fail are listed with the reason, never dropped silently.
 * The file is read in the browser and never uploaded.
 */

/** RFC 4180: quoted fields, doubled quotes, commas and newlines inside quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = "", q = false
  const src = text.replace(/^\uFEFF/, "")
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++ } else q = false }
      else field += c
    } else if (c === '"' && field === "") q = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(field); field = ""
      if (row.some((x) => x.trim() !== "")) rows.push(row)
      row = []
    } else field += c
  }
  row.push(field)
  if (row.some((x) => x.trim() !== "")) rows.push(row)
  return rows
}

export const FIELDS = [
  { key: "number", label: "Invoice number", required: true, aliases: ["invoice number", "invoice no", "invoice", "invoicenumber", "number", "inv no", "doc number", "docnumber", "num"] },
  { key: "customer", label: "Customer", required: true, aliases: ["customer", "customer name", "contact", "contactname", "contact name", "client", "account name", "name"] },
  { key: "kind", label: "Customer type (business / consumer)", required: false, aliases: ["customer type", "type", "kind", "b2b", "account type", "customer kind"] },
  { key: "contact", label: "Contact first name", required: false, aliases: ["contact first name", "first name", "firstname", "attention", "attn", "contact person"] },
  { key: "email", label: "Email", required: true, aliases: ["email", "e-mail", "email address", "emailaddress", "billing email", "accounts email"] },
  { key: "issued", label: "Invoice date", required: true, aliases: ["invoice date", "invoicedate", "date", "issue date", "issued", "txn date", "txndate"] },
  { key: "due", label: "Due date", required: true, aliases: ["due date", "duedate", "due", "payment due"] },
  { key: "total", label: "Total (incl. VAT)", required: true, aliases: ["total", "amount", "invoice total", "gross", "total amount", "totalamt", "invoice amount"] },
  { key: "paid", label: "Amount paid", required: false, aliases: ["amount paid", "paid", "invoiceamountpaid", "invoice amount paid", "payments"] },
  { key: "outstanding", label: "Amount due", required: false, aliases: ["amount due", "amountdue", "outstanding", "balance", "invoiceamountdue", "invoice amount due", "balance due"] },
  { key: "currency", label: "Currency", required: false, aliases: ["currency", "currency code", "currencycode"] },
  { key: "po", label: "PO number", required: false, aliases: ["po", "po number", "purchase order", "reference", "customer reference", "your ref"] },
  { key: "description", label: "Description", required: false, aliases: ["description", "job", "details", "memo", "project"] },
] as const
export type FieldKey = (typeof FIELDS)[number]["key"]
export type Mapping = Record<FieldKey, number>

const norm = (h: string) => h.toLowerCase().replace(/^\*/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim()

export function autoMap(headers: string[]): Mapping {
  const h = headers.map(norm)
  const used = new Set<number>()
  const map = {} as Mapping
  for (const f of FIELDS) {
    let i = h.findIndex((x, j) => !used.has(j) && (x === f.key || x === norm(f.label)))
    if (i < 0) i = h.findIndex((x, j) => !used.has(j) && (f.aliases as readonly string[]).includes(x))
    map[f.key] = i
    if (i >= 0) used.add(i)
  }
  return map
}

/** "2027-02-15", "15/02/2027" or "15/2/27" (UK order). */
export function parseDate(v: string): string | null {
  const s = v.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) { const k = keyOf(+m[1], +m[2], +m[3]); return isValidKey(k) && k === `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` ? k : null }
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2}|\d{4})$/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    const k = keyOf(y, +m[2], +m[1])
    return k === `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` ? k : null
  }
  return null
}

/** "£1,234.50", "1234.5", "1,234" → pence. Negative or unreadable amounts are null. */
export function parseMoney(v: string): number | null {
  const s = v.trim().replace(/^£/, "").replace(/,/g, "").replace(/\s/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  return Math.round(parseFloat(s) * 100)
}

export function parseKind(v: string): CustomerKind | null | "unknown" {
  const s = v.trim().toLowerCase()
  if (!s) return "unknown"
  if (["business", "b2b", "company", "trade", "commercial", "ltd", "yes", "true"].includes(s)) return "business"
  if (["consumer", "b2c", "individual", "private", "homeowner", "domestic", "residential", "no", "false"].includes(s)) return "consumer"
  return null
}

export const isExampleEmail = (e: string) => /^[^\s@]+@example\.(com|org|net)$/i.test(e.trim())
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)

export interface Parsed { customers: Customer[]; invoices: Invoice[]; rejected: Rejected[]; warnings: string[]; skippedPaid: number }

/**
 * Turn rows into customers and open invoices. `demo` refuses any address that isn't @example.com, so the demo can
 * never email a real person. Customers with no type are treated as consumers: statutory interest is never shown
 * to anyone unless they're marked as a business.
 */
export function validate(rows: string[][], map: Mapping, opts: { today: string; demo: boolean; existing?: Map<string, Customer> }): Parsed {
  const customers = new Map<string, Customer>(), invoices: Invoice[] = [], rejected: Rejected[] = [], warnings: string[] = []
  const seen = new Map<string, number>()
  let untyped = 0, skippedPaid = 0, merged = 0
  const get = (r: string[], k: FieldKey) => (map[k] >= 0 ? (r[map[k]] ?? "").trim() : "")
  rows.forEach((r, idx) => {
    const row = idx + 2
    const raw = r.join(", ").slice(0, 160)
    const reject = (reason: string) => rejected.push({ row, reason, raw })
    const number = get(r, "number"), name = get(r, "customer"), email = get(r, "email").toLowerCase()
    if (!number) return reject("No invoice number.")
    if (seen.has(number.toLowerCase())) { merged++; return }
    if (!name) return reject("No customer name.")
    if (!EMAIL.test(email)) return reject(email ? `"${email}" isn't an email address.` : "No email address to send reminders to.")
    if (opts.demo && !isExampleEmail(email)) return reject("Demo: only @example.com addresses are accepted, so nobody real can be emailed.")
    const currency = get(r, "currency").toUpperCase()
    if (currency && currency !== "GBP") return reject(`Currency ${currency}: Billhook chases sterling invoices only.`)
    const issued = parseDate(get(r, "issued")), due = parseDate(get(r, "due"))
    if (!issued) return reject(`Invoice date "${get(r, "issued")}" isn't a date (use 2027-02-15 or 15/02/2027).`)
    if (!due) return reject(`Due date "${get(r, "due")}" isn't a date (use 2027-02-15 or 15/02/2027).`)
    if (daysFrom(issued, due) < 0) return reject("The due date is before the invoice date.")
    if (daysFrom(issued, opts.today) < 0) return reject("The invoice date is in the future.")
    const total = parseMoney(get(r, "total"))
    if (total === null || total === 0) return reject(`Total "${get(r, "total")}" isn't an amount.`)
    let paid = 0
    const paidV = get(r, "paid"), outV = get(r, "outstanding")
    if (outV) { const o = parseMoney(outV); if (o === null) return reject(`Amount due "${outV}" isn't an amount.`); paid = total - o }
    else if (paidV) { const p = parseMoney(paidV); if (p === null) return reject(`Amount paid "${paidV}" isn't an amount.`); paid = p }
    if (paid < 0 || paid > total) return reject("The amount paid or due doesn't fit the total.")
    if (paid === total) { skippedPaid++; seen.set(number.toLowerCase(), row); return }
    const kindV = parseKind(get(r, "kind"))
    if (kindV === null) return reject(`Customer type "${get(r, "kind")}": use business or consumer.`)
    const kind: CustomerKind = kindV === "unknown" ? "consumer" : kindV
    if (kindV === "unknown") untyped++
    const cid = `cust-${slug(name)}`
    const prev = customers.get(cid) ?? opts.existing?.get(cid)
    if (prev && prev.email !== email) warnings.push(`${name}: row ${row} has a different email from earlier rows; the first one is used.`)
    if (prev && prev.kind !== kind && kindV !== "unknown") warnings.push(`${name}: row ${row} gives a different customer type; the first one is used.`)
    if (!prev) customers.set(cid, { id: cid, name, kind, contact: get(r, "contact") || "there", email })
    seen.set(number.toLowerCase(), row)
    const inv: Invoice = { id: `inv-${slug(number)}`, number, customerId: cid, issued, due, total: total - paid, description: get(r, "description") || "Invoice", po: get(r, "po") || undefined }
    if (paid > 0) inv.description = `${inv.description} (part paid: balance imported)`
    invoices.push(inv)
  })
  if (untyped) warnings.push(`${untyped} invoice${untyped === 1 ? " has" : "s have"} no customer type, so ${untyped === 1 ? "it's" : "they're"} treated as consumer: no statutory interest is ever shown for ${untyped === 1 ? "it" : "them"}.`)
  if (merged) warnings.push(`${merged} row${merged === 1 ? " repeats an invoice number" : "s repeat invoice numbers"} (line items, probably) and ${merged === 1 ? "was" : "were"} merged into the first row.`)
  if (skippedPaid) warnings.push(`${skippedPaid} invoice${skippedPaid === 1 ? " is" : "s are"} already paid in full and ${skippedPaid === 1 ? "wasn't" : "weren't"} imported.`)
  return { customers: [...customers.values()], invoices, rejected, warnings, skippedPaid }
}
