import type { Metadata } from "next"
import Link from "next/link"
import { Calculator, RateTable } from "@/components/interest"
import { CHECKED } from "@/lib/site"

export const metadata: Metadata = {
  title: "UK late payment interest calculator (business to business)",
  description: "Work out statutory interest and the fixed £40, £70 or £100 under the Late Payment of Commercial Debts (Interest) Act 1998, with the Bank of England rate that applies. Business to business only.",
  alternates: { canonical: "/calculator" },
}

export default function Page() {
  return (
    <div className="wrap">
      <div className="pb-4 pt-7">
        <p className="mb-2 font-mono text-[0.8rem] font-semibold uppercase tracking-wider text-hazel-dark">Late payment interest calculator · UK</p>
        <h1 className="mb-3 text-[2rem] font-bold leading-tight sm:text-[2.4rem]">What a late business customer owes on top.</h1>
        <div className="grid max-w-[72ch] gap-2 text-[1.03rem] text-ink-2">
          <p className="m-0">When one business pays another late, the Late Payment of Commercial Debts (Interest) Act 1998 lets the supplier charge simple interest at 8% over the Bank of England&apos;s Bank Rate, plus a fixed sum for each invoice. It covers England, Wales, Scotland and Northern Ireland. It doesn&apos;t cover sales to consumers.</p>
        </div>
      </div>
      <Calculator />
      <section aria-labelledby="rules" className="mt-8 grid gap-3">
        <h2 id="rules" className="m-0 text-[1.45rem] font-bold">The rules it uses</h2>
        <ul className="m-0 grid max-w-[80ch] gap-1.5 pl-5">
          <li><strong>Rate:</strong> 8% plus Bank Rate. Bank Rate on 31 December sets the rate for debts whose interest starts from 1 January to 30 June; Bank Rate on 30 June sets it for 1 July to 31 December. The rate then stays fixed for that debt.</li>
          <li><strong>From when:</strong> the day after the agreed due date. If no date was agreed, 30 days after the later of the work being done and the customer getting the invoice. Agreed terms longer than 60 days only count if they aren&apos;t grossly unfair to the supplier.</li>
          <li><strong>Simple interest:</strong> no interest on interest. Per day = amount × rate ÷ 365.</li>
          <li><strong>Fixed sum per invoice:</strong> £40 under £1,000, £70 from £1,000 to under £10,000, £100 from £10,000. Reasonable recovery costs above that can be claimed too.</li>
          <li><strong>Your own terms come first:</strong> if the contract sets its own fair late-payment charge (a &ldquo;substantial remedy&rdquo;), that replaces statutory interest.</li>
          <li><strong>The law may change:</strong> the Commercial Payments Bill (introduced 19 May 2026) would cap payment terms and stop contracts excluding statutory interest. On {CHECKED} it was in the House of Commons and not yet law. It keeps the rate and the fixed sums as they are.</li>
        </ul>
        <RateTable />
        <p className="m-0 max-w-[80ch] text-[0.95rem] text-ink-2">Bank Rate from the Bank of England, checked {CHECKED}. Sources and section numbers are on <Link href="/how-it-works#sources">how it works</Link>. This is a calculator, not legal advice.</p>
      </section>
    </div>
  )
}
