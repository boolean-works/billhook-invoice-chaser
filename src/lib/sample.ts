import { DEMO_START, HISTORY_START } from "@/engine/business"
import { seed } from "@/engine/seed"
import { afterReminder, aged, dso, pauses, timeToPay } from "@/engine/stats"

let memo: ReturnType<typeof build> | null = null
function build() {
  const { state: s } = seed()
  const ar = afterReminder(s, HISTORY_START, DEMO_START)
  const p = pauses(s, DEMO_START)
  return {
    invoices: s.invoices.size,
    reminders: s.sent.length,
    collected: ar.total,
    viaLink: ar.viaLink,
    payments: s.payments.length,
    dso: Math.round(dso(s, DEMO_START).days),
    owed: aged(s, DEMO_START).total,
    overdue: aged(s, DEMO_START).overdue,
    queries: p.disputes,
    promises: p.promisesMade,
    medianLate: timeToPay(s, HISTORY_START, DEMO_START).medianLate,
  }
}
/** The sample run's headline numbers, worked out once at build time from the same seed the demo uses. */
export const sample = () => (memo ??= build())
