import type { Metadata } from "next"
import { Dashboard } from "./dashboard"

export const metadata: Metadata = { title: "Dashboard", description: "Aged debt, days sales outstanding, cash collected and what the reminders brought in, each computed from the sample business's payments with the formula shown." }

export default function Page() {
  return <div className="wrap"><Dashboard /></div>
}
