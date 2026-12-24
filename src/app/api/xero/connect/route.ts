import { connection } from "next/server"
import { adapters, env } from "@/lib/adapters"
import { startState } from "@/lib/oauth"
import { clientIp, overLimit } from "@/lib/rate-limit"

/**
 * Starts Xero's OAuth 2.0 flow. Off unless XERO_CLIENT_ID, XERO_CLIENT_SECRET and XERO_REDIRECT_URI are set, and
 * admin-only. Granular read scopes (Xero apps created from 2 March 2026 use these): invoices and contacts, read only.
 */
const XERO_SCOPES = "openid profile email accounting.invoices.read accounting.contacts.read"

export async function GET(req: Request) {
  await connection()
  if (overLimit(`xero:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!adapters.xero()) return Response.json({ error: "Xero connector is off" }, { status: 503 })
  const st = startState(req)
  if (!st.ok) return st.res
  const u = new URL("https://login.xero.com/identity/connect/authorize")
  u.search = new URLSearchParams({ response_type: "code", client_id: env("XERO_CLIENT_ID"), redirect_uri: env("XERO_REDIRECT_URI"), scope: XERO_SCOPES, state: st.state }).toString()
  return new Response(null, { status: 302, headers: { Location: u.toString(), "Set-Cookie": st.cookie } })
}
