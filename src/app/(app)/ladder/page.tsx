import type { Metadata } from "next"
import { Ladder } from "./ladder"

export const metadata: Metadata = { title: "Reminder ladder", description: "Five reminders from a friendly heads-up to a firm 30-day note, each with an editable template, a pay-now link and a check that blocks threats." }

export default function Page() {
  return <div className="wrap"><Ladder /></div>
}
