import type { Metadata } from "next"
import { DemoHome } from "./demo-home"

export const metadata: Metadata = { title: "Demo: a Glasgow joinery's invoices", description: "Try Billhook on a sample joinery business: the morning's reminders, a query that paused the ladder, a promise to pay, and a pay-now link that settles an invoice." }

export default function Page() {
  return (
    <div className="wrap">
      <DemoHome />
    </div>
  )
}
