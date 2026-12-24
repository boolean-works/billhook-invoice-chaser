import { timingSafeEqual } from "node:crypto"

/**
 * Outside services. Each one turns on only when its own environment variables are set, and none has been tested
 * against a live account (marked unverified in the README). The public demo never calls them.
 */
export const env = (k: string) => process.env[k]?.trim() || ""

export const adapters = {
  email: () => !!(env("RESEND_API_KEY") && env("BILLHOOK_EMAIL_FROM")),
  stripe: () => !!env("STRIPE_SECRET_KEY"),
  stripeWebhook: () => !!env("STRIPE_WEBHOOK_SECRET"),
  xero: () => !!(env("XERO_CLIENT_ID") && env("XERO_CLIENT_SECRET") && env("XERO_REDIRECT_URI")),
  quickbooks: () => !!(env("QBO_CLIENT_ID") && env("QBO_CLIENT_SECRET") && env("QBO_REDIRECT_URI")),
}
export const status = () => Object.fromEntries(Object.entries(adapters).map(([k, f]) => [k, f()]))

/** Constant-time string comparison. */
export function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** The admin token guards every route that could reach a real person or a real account. */
export function isAdmin(req: Request) {
  const want = env("BILLHOOK_ADMIN_TOKEN")
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? ""
  return !!want && same(got, want)
}

/** Only addresses listed in BILLHOOK_VERIFIED_RECIPIENTS can receive anything. */
export function verifiedRecipient(to: string) {
  return env("BILLHOOK_VERIFIED_RECIPIENTS").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(to.trim().toLowerCase())
}

export async function sendEmail(to: string, subject: string, text: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("BILLHOOK_EMAIL_FROM"), to: [to], subject, text, reply_to: env("BILLHOOK_REPLY_TO") || undefined }),
  })
  if (!r.ok) throw new Error(`Resend ${r.status}`)
  return ((await r.json()) as { id?: string }).id ?? "sent"
}
