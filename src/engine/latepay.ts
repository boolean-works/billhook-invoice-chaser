import { addDays, daysFrom, longDate } from "./time"
import type { Invoice } from "./types"

/**
 * Statutory interest and fixed compensation under the Late Payment of Commercial Debts (Interest) Act 1998.
 * Business to business only (s.2(1): both sides acting in the course of a business). Checked 24 December 2026.
 *
 * - Rate: 8% over the Bank of England's official dealing rate (Bank Rate) in force on 31 December, for interest that
 *   starts between 1 January and 30 June, or on 30 June, for interest that starts between 1 July and 31 December.
 *   The rate is then fixed for the life of the debt. Scotland has its own identical order (SSI 2002/336, art. 4);
 *   England, Wales and Northern Ireland use SI 2002/1675, art. 4.
 * - Simple interest (s.1(1)). Daily figure = debt × rate ÷ 365, as in GOV.UK's worked example.
 * - Fixed sum per debt (s.5A): £40 under £1,000, £70 from £1,000 to under £10,000, £100 from £10,000. Reasonable
 *   recovery costs above that can also be claimed (s.5A(2A)); not calculated here.
 * - Bank Rate history from the Bank of England's Bank Rate database.
 *
 * Not legal advice. A contract can replace statutory interest with its own "substantial remedy" (s.8, s.9).
 */

export const UPLIFT = 8

export interface RefPeriod { from: string; to: string; setOn: string; bankRate: number; note?: string }

export const REFERENCE_RATES: RefPeriod[] = [
  { from: "2025-01-01", to: "2025-06-30", setOn: "2024-12-31", bankRate: 4.75 },
  { from: "2025-07-01", to: "2025-12-31", setOn: "2025-06-30", bankRate: 4.25 },
  { from: "2026-01-01", to: "2026-06-30", setOn: "2025-12-31", bankRate: 3.75 },
  { from: "2026-07-01", to: "2026-12-31", setOn: "2026-06-30", bankRate: 3.75 },
  { from: "2027-01-01", to: "2027-06-30", setOn: "2026-12-31", bankRate: 4.0, note: "Bank Rate has been 4.00% since 5 November 2026, and the next decision isn't due until 4 February 2027, so this is the rate in force on 31 December 2026." },
]

export const referenceFor = (interestStarts: string) => REFERENCE_RATES.find((r) => daysFrom(r.from, interestStarts) >= 0 && daysFrom(interestStarts, r.to) >= 0) ?? null

export function fixedSum(debt: number) {
  if (debt >= 1_000_000) return 10_000
  if (debt >= 100_000) return 7_000
  return 4_000
}

export interface Calc {
  applies: boolean
  reason?: string
  /** Interest runs from the day after the due date. */
  starts: string
  ref?: RefPeriod
  rate?: number
  days: number
  /** Pence per day, unrounded. */
  daily: number
  interest: number
  fixed: number
  total: number
}

/**
 * Work out what could be claimed on `debt` pence, due on `due`, if paid on `until`. Returns applies: false (with the
 * reason) for consumers, for debts that aren't late, and for dates outside the rate table.
 */
export function calculate(x: { debt: number; due: string; until: string; b2b: boolean }): Calc {
  const starts = addDays(x.due, 1)
  const none = (reason: string): Calc => ({ applies: false, reason, starts, days: 0, daily: 0, interest: 0, fixed: 0, total: 0 })
  if (!x.b2b) return none("The Act only covers sales between businesses. Consumers are never charged statutory interest or fixed sums.")
  if (!Number.isInteger(x.debt) || x.debt <= 0) return none("Enter the amount owed.")
  const days = daysFrom(x.due, x.until)
  if (days <= 0) return none("It isn't late yet: interest starts the day after the due date.")
  const ref = referenceFor(starts)
  if (!ref) {
    const first = REFERENCE_RATES[0].from, last = REFERENCE_RATES.at(-1)!.to
    return none(daysFrom(starts, first) > 0 ? `This calculator covers interest starting from ${longDate(first)}.` : `The rate for interest starting after ${longDate(last)} depends on Bank Rate on 30 June 2027, which isn't known yet.`)
  }
  const rate = ref.bankRate + UPLIFT
  const daily = (x.debt * rate) / 100 / 365
  const interest = Math.round(daily * days)
  const fixed = fixedSum(x.debt)
  return { applies: true, starts, ref, rate, days, daily, interest, fixed, total: x.debt + interest + fixed }
}

export const pct = (n: number) => `${n.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1")}%`

/**
 * The one neutral sentence {late_payment_line} adds for a business customer, when the business has switched it on.
 * It states the position and says nothing has been added. Consumers never get it (see render()).
 */
export function lateLine(inv: Invoice, today: string): string {
  const ref = referenceFor(addDays(inv.due, 1))
  if (!ref || daysFrom(inv.due, today) <= 0) return ""
  return `As this invoice is between two businesses, statutory interest of ${pct(ref.bankRate + UPLIFT)} a year can apply from the day after it was due, under the Late Payment of Commercial Debts (Interest) Act 1998. We haven't added any.`
}
