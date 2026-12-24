import assert from "node:assert/strict"
import { test } from "node:test"
import { autoMap, parseCsv, validate } from "@/engine/csv"
import { mapQbo, mapXero, toCsv } from "./accounting"

test("Xero: approved sales invoices still owed become import rows, with emails from the contacts", () => {
  const rows = mapXero([
    { Type: "ACCREC", Status: "AUTHORISED", InvoiceNumber: "INV-9", Reference: "PO 12", Contact: { ContactID: "c1", Name: "Glen Café, Ltd" }, DateString: "2027-02-01T00:00:00", DueDateString: "2027-03-03T00:00:00", Total: 1200, AmountDue: 700, CurrencyCode: "GBP", LineItems: [{ Description: "Counter" }] },
    { Type: "ACCREC", Status: "PAID", InvoiceNumber: "INV-8", AmountDue: 0 },
    { Type: "ACCPAY", Status: "AUTHORISED", InvoiceNumber: "BILL-1", AmountDue: 50 },
    { Type: "ACCREC", Status: "DRAFT", InvoiceNumber: "INV-7", AmountDue: 90 },
  ], [{ ContactID: "c1", EmailAddress: "glen@example.com" }])
  assert.equal(rows.length, 1)
  const csv = toCsv(rows)
  assert.match(csv, /"Glen Café, Ltd"/)
  const parsed = parseCsv(csv)
  const r = validate(parsed.slice(1), autoMap(parsed[0]), { today: "2027-03-05", demo: true })
  assert.equal(r.invoices.length, 1)
  assert.equal(r.invoices[0].total, 70000) // the balance, not the original total
  assert.equal(r.customers[0].kind, "consumer") // Xero doesn't say, so no statutory interest until marked as a business
})

test("QuickBooks: invoices with a balance become import rows", () => {
  const rows = mapQbo([
    { DocNumber: "1042", TxnDate: "2027-02-10", DueDate: "2027-03-12", TotalAmt: 480, Balance: 480, CustomerRef: { value: "5", name: "Kelburn Studio" }, BillEmail: { Address: "kelburn@example.com" }, CurrencyRef: { value: "GBP" } },
    { DocNumber: "1041", Balance: 0 },
  ])
  assert.equal(rows.length, 1)
  const parsed = parseCsv(toCsv(rows))
  const r = validate(parsed.slice(1), autoMap(parsed[0]), { today: "2027-03-05", demo: true })
  assert.equal(r.invoices[0].number, "1042")
  assert.equal(r.invoices[0].due, "2027-03-12")
})
