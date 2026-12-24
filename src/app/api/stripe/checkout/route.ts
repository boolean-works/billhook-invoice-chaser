import { connection } from "next/server"
import { z } from "zod"
import { adapters, isAdmin } from "@/lib/adapters"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { createCheckoutSession } from "@/lib/stripe"

const Body = z.object({
  invoiceNumber: z.string().min(1).max(40),
  amount: z.number().int().min(30).max(10_000_000),
  customerEmail: z.email().max(200),
  description: z.string().max(200).default("Invoice payment"),
})

/**
 * Creates a Stripe Checkout Session for one invoice. Off unless STRIPE_SECRET_KEY is set, and admin-only: the demo
 * keeps its invoices in the visitor's browser, so a real deployment would look the amount up in its own database
 * rather than trust a request.
 */
export async function POST(req: Request) {
  await connection()
  if (overLimit(`checkout:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!adapters.stripe()) return Response.json({ error: "Stripe adapter is off" }, { status: 503 })
  if (!isAdmin(req)) return Response.json({ error: "Admin token required" }, { status: 401 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 })
  try {
    const session = await createCheckoutSession({ ...parsed.data, origin: new URL(req.url).origin })
    return Response.json({ ok: true, ...session })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Stripe failed" }, { status: 502 })
  }
}
