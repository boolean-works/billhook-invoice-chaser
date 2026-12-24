import type { Metadata } from "next"
import { ImportClient } from "./import-client"

export const metadata: Metadata = { title: "Import", description: "Import unpaid invoices from a CSV export: match the columns, see every rejected row with its reason, and import only what passes. Xero and QuickBooks Online connectors are built and switched off." }

export default function Page() {
  return <div className="wrap"><ImportClient /></div>
}
