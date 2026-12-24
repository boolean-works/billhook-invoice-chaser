import type { ReactNode } from "react"
import { ClockStrip } from "@/components/clock-strip"
import { DemoProvider } from "@/lib/demo"
import { BUSINESS } from "@/engine/business"

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DemoProvider>
      <div className="border-b border-[#ecd9a8] bg-ochre-soft">
        <p className="wrap py-2 text-[0.95rem] text-ink">
          <strong>Sample business.</strong> {BUSINESS.name} in {BUSINESS.area}, {BUSINESS.city} is fictional, and so are its customers and invoices. Reminders go to an on-screen outbox and the pay page is a sandbox: no email is sent and no card is charged.
        </p>
      </div>
      <ClockStrip />
      {children}
    </DemoProvider>
  )
}
