import type { Metadata } from "next"
import { Suspense } from "react"
import { PayPage } from "./pay"

export const metadata: Metadata = { title: "Pay an invoice (sandbox)", robots: { index: false, follow: false } }

/** Tokens live in the visitor's browser, so one placeholder is prerendered and the page reads the token client-side. */
export function generateStaticParams() {
  return [{ token: "sample" }]
}

export default function Page() {
  return (
    <div className="wrap max-w-xl py-10">
      <Suspense fallback={<p>Loading&hellip;</p>}><PayPage /></Suspense>
    </div>
  )
}
