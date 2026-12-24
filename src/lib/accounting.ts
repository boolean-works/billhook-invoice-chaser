/**
 * Xero and QuickBooks Online: read unpaid sales invoices and turn them into the same CSV the import page takes.
 * Stateless on purpose: connect, fetch once, download the CSV, nothing stored. Both are unverified (no developer
 * account was used to test them); the mapping functions are unit-tested against payloads shaped like the docs.
 */

export const CSV_HEADERS = ["InvoiceNumber", "ContactName", "Customer Type", "EmailAddress", "InvoiceDate", "DueDate", "Total", "InvoiceAmountDue", "Currency", "Reference", "Description"] as const
type Row = Record<(typeof CSV_HEADERS)[number], string>

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
export const toCsv = (rows: Row[]) => [CSV_HEADERS.join(","), ...rows.map((r) => CSV_HEADERS.map((h) => cell(r[h] ?? "")).join(","))].join("\n") + "\n"
const money = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(2) : "")
const day = (s: string | undefined) => (s ?? "").slice(0, 10)

/* ---------------------------------------------------------------- Xero */

export interface XeroInvoice {
  Type?: string; InvoiceNumber?: string; Reference?: string; Status?: string
  Contact?: { ContactID?: string; Name?: string }
  DateString?: string; DueDateString?: string
  Total?: number; AmountDue?: number; CurrencyCode?: string
  LineItems?: { Description?: string }[]
}
export interface XeroContact { ContactID?: string; EmailAddress?: string }

/**
 * Sales invoices (ACCREC) that are approved and still owed. Xero doesn't say whether a contact is a business or a
 * person, so the type is left blank and the import treats it as consumer until someone marks it: statutory interest
 * is never shown by mistake.
 */
export function mapXero(invoices: XeroInvoice[], contacts: XeroContact[]): Row[] {
  const email = new Map(contacts.map((c) => [c.ContactID ?? "", c.EmailAddress ?? ""]))
  return invoices
    .filter((i) => i.Type === "ACCREC" && i.Status === "AUTHORISED" && (i.AmountDue ?? 0) > 0)
    .map((i) => ({
      InvoiceNumber: i.InvoiceNumber ?? "", ContactName: i.Contact?.Name ?? "", "Customer Type": "", EmailAddress: email.get(i.Contact?.ContactID ?? "") ?? "",
      InvoiceDate: day(i.DateString), DueDate: day(i.DueDateString), Total: money(i.Total), InvoiceAmountDue: money(i.AmountDue), Currency: i.CurrencyCode ?? "",
      Reference: i.Reference ?? "", Description: i.LineItems?.[0]?.Description?.slice(0, 120) ?? "",
    }))
}

/* ---------------------------------------------------------------- QuickBooks Online */

export interface QboInvoice {
  DocNumber?: string; TxnDate?: string; DueDate?: string; TotalAmt?: number; Balance?: number
  CustomerRef?: { value?: string; name?: string }; BillEmail?: { Address?: string }; CurrencyRef?: { value?: string }
  CustomerMemo?: { value?: string }; PrivateNote?: string
}

export function mapQbo(invoices: QboInvoice[]): Row[] {
  return invoices
    .filter((i) => (i.Balance ?? 0) > 0)
    .map((i) => ({
      InvoiceNumber: i.DocNumber ?? "", ContactName: i.CustomerRef?.name ?? "", "Customer Type": "", EmailAddress: i.BillEmail?.Address ?? "",
      InvoiceDate: day(i.TxnDate), DueDate: day(i.DueDate), Total: money(i.TotalAmt), InvoiceAmountDue: money(i.Balance), Currency: i.CurrencyRef?.value ?? "",
      Reference: "", Description: (i.CustomerMemo?.value ?? "").slice(0, 120),
    }))
}
