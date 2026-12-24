import { createHmac } from "node:crypto"
import { env, same } from "./adapters"

/**
 * Stripe webhook signature check, as documented: the Stripe-Signature header carries a timestamp (t) and one or more
 * v1 signatures. Each v1 is HMAC-SHA256 of "<t>.<raw body>" with the endpoint's signing secret, hex-encoded.
 * Events older than the tolerance are refused, so a captured request can't be replayed later.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header || !secret) return false
  const parts = header.split(",").map((p) => p.trim().split("="))
  const t = parts.find(([k]) => k === "t")?.[1]
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "")
  if (!t || !/^\d+$/.test(t) || !sigs.length) return false
  if (Math.abs(nowSec - Number(t)) > toleranceSec) return false
  const want = createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex")
  return sigs.some((s) => same(s, want))
}

export interface CheckoutInput { invoiceNumber: string; amount: number; customerEmail: string; description: string; origin: string }

/**
 * One Checkout Session per invoice, for exactly what's owed, with the invoice number in the metadata. Sessions expire
 * (24 hours by default), so the reminder carries Billhook's own stable /pay/<token> link and a fresh session is made
 * each time it's opened, for whatever is still owed then.
 */
export async function createCheckoutSession(x: CheckoutInput) {
  const f = new URLSearchParams()
  f.set("mode", "payment")
  f.set("line_items[0][quantity]", "1")
  f.set("line_items[0][price_data][currency]", "gbp")
  f.set("line_items[0][price_data][unit_amount]", String(x.amount))
  f.set("line_items[0][price_data][product_data][name]", `Invoice ${x.invoiceNumber}`)
  f.set("line_items[0][price_data][product_data][description]", x.description.slice(0, 200))
  f.set("customer_email", x.customerEmail)
  f.set("metadata[invoice_number]", x.invoiceNumber)
  f.set("client_reference_id", x.invoiceNumber.slice(0, 200))
  f.set("payment_intent_data[metadata][invoice_number]", x.invoiceNumber)
  f.set("success_url", `${x.origin}/pay/done?invoice=${encodeURIComponent(x.invoiceNumber)}`)
  f.set("cancel_url", `${x.origin}/pay/cancelled?invoice=${encodeURIComponent(x.invoiceNumber)}`)
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  })
  if (!r.ok) throw new Error(`Stripe ${r.status}`)
  const j = (await r.json()) as { id: string; url: string }
  return { id: j.id, url: j.url }
}
