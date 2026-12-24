import type { Metadata } from "next"
import { Outbox } from "./outbox"

export const metadata: Metadata = { title: "Outbox", description: "Every reminder the sample business has sent and the ones queued next, each with its own pay-now link. Act as the customer: pay, query the invoice or promise to pay." }

export default function Page() {
  return <div className="wrap"><Outbox /></div>
}
