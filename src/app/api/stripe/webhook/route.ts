import { connection } from "next/server"
import { env } from "@/lib/adapters"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { verifyStripeSignature } from "@/lib/stripe"

/**
 * Stripe calls this when a Checkout Session completes. The signature is checked against STRIPE_WEBHOOK_SECRET before
 * anything is read. With no database in the demo, a deployment records the payment against the invoice number in
 * the session's metadata; here the route verifies, parses and acknowledges.
 */
export async function POST(req: Request) {
  await connection()
  if (overLimit(`stripe:${clientIp(req)}`, 60)) return Response.json({ error: "Too many requests" }, { status: 429 })
  const secret = env("STRIPE_WEBHOOK_SECRET")
  if (!secret) return Response.json({ error: "Stripe webhook is off" }, { status: 503 })
  const raw = await req.text()
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) return Response.json({ error: "Bad signature" }, { status: 400 })
  let event: { type?: string; data?: { object?: { metadata?: { invoice_number?: string }; amount_total?: number; payment_status?: string } } }
  try { event = JSON.parse(raw) } catch { return Response.json({ error: "Bad JSON" }, { status: 400 }) }
  // Card payments arrive as checkout.session.completed with payment_status "paid"; slower methods (bank debits)
  // complete later as checkout.session.async_payment_succeeded.
  const paid = (event.type === "checkout.session.completed" && event.data?.object?.payment_status === "paid") || event.type === "checkout.session.async_payment_succeeded"
  if (paid && event.data?.object) {
    const o = event.data.object
    return Response.json({ received: true, invoice: o.metadata?.invoice_number ?? null, amount: o.amount_total ?? null })
  }
  return Response.json({ received: true })
}
