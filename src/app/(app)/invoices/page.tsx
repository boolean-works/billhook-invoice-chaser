import type { Metadata } from "next"
import { Suspense } from "react"
import { Loading } from "@/components/ui"
import { Invoices } from "./invoices"

export const metadata: Metadata = { title: "Invoices", description: "The sample joinery's invoices: what's owed, how late, which reminder went last, and what's paused. Record payments, promises and queries." }

export default function Page() {
  return (
    <div className="wrap">
      <div className="pb-4 pt-7">
        <p className="mb-2 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">Invoices</p>
        <h1 className="mb-3 text-[2rem] font-bold leading-tight sm:text-[2.4rem]">Every invoice, and where it stands.</h1>
        <p className="max-w-[72ch] text-[1.03rem] text-ink-2">Open one to see its history, record a payment or a promise, settle a query, or work out statutory late-payment interest (business customers only).</p>
      </div>
      <Suspense fallback={<Loading />}><Invoices /></Suspense>
    </div>
  )
}
