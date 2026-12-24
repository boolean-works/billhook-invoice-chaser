import { connection } from "next/server"
import { adapters, env } from "@/lib/adapters"
import { startState } from "@/lib/oauth"
import { clientIp, overLimit } from "@/lib/rate-limit"

/** Starts Intuit's OAuth 2.0 flow for QuickBooks Online. Off unless QBO_CLIENT_ID, QBO_CLIENT_SECRET and QBO_REDIRECT_URI are set; admin-only. */
export async function GET(req: Request) {
  await connection()
  if (overLimit(`qbo:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!adapters.quickbooks()) return Response.json({ error: "QuickBooks connector is off" }, { status: 503 })
  const st = startState(req)
  if (!st.ok) return st.res
  const u = new URL("https://appcenter.intuit.com/connect/oauth2")
  u.search = new URLSearchParams({ client_id: env("QBO_CLIENT_ID"), response_type: "code", scope: "com.intuit.quickbooks.accounting", redirect_uri: env("QBO_REDIRECT_URI"), state: st.state }).toString()
  return new Response(null, { status: 302, headers: { Location: u.toString(), "Set-Cookie": st.cookie } })
}
