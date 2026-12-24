import { connection } from "next/server"
import { mapXero, toCsv, type XeroContact, type XeroInvoice } from "@/lib/accounting"
import { adapters, env } from "@/lib/adapters"
import { checkState, csvResponse } from "@/lib/oauth"
import { clientIp, overLimit } from "@/lib/rate-limit"

/**
 * Xero sends the user back here. Exchange the code, read approved sales invoices that are still owed, and hand back a
 * CSV for the import page. Nothing is stored: no tokens, no invoices. Unverified: not run against a live Xero app.
 */
export async function GET(req: Request) {
  await connection()
  if (overLimit(`xero:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!adapters.xero()) return Response.json({ error: "Xero connector is off" }, { status: 503 })
  if (!checkState(req)) return Response.json({ error: "State check failed" }, { status: 400 })
  const code = new URL(req.url).searchParams.get("code")
  if (!code) return Response.json({ error: "No code" }, { status: 400 })
  try {
    const tok = await fetch("https://identity.xero.com/connect/token", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${env("XERO_CLIENT_ID")}:${env("XERO_CLIENT_SECRET")}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: env("XERO_REDIRECT_URI") }),
    })
    if (!tok.ok) throw new Error(`Xero token ${tok.status}`)
    const { access_token } = (await tok.json()) as { access_token: string }
    const auth = { Authorization: `Bearer ${access_token}`, Accept: "application/json" }
    const conns = (await (await fetch("https://api.xero.com/connections", { headers: auth })).json()) as { tenantId: string }[]
    const tenant = conns[0]?.tenantId
    if (!tenant) throw new Error("No Xero organisation connected")
    const h = { ...auth, "xero-tenant-id": tenant }
    const invoices: XeroInvoice[] = []
    for (let page = 1; page <= 20; page++) {
      const q = new URLSearchParams({ Statuses: "AUTHORISED", where: 'Type=="ACCREC"', page: String(page) })
      const r = await fetch(`https://api.xero.com/api.xro/2.0/Invoices?${q}`, { headers: h })
      if (!r.ok) throw new Error(`Xero invoices ${r.status}`)
      const batch = ((await r.json()) as { Invoices?: XeroInvoice[] }).Invoices ?? []
      invoices.push(...batch)
      if (batch.length < 100) break
    }
    const ids = [...new Set(invoices.map((i) => i.Contact?.ContactID).filter(Boolean))] as string[]
    const contacts: XeroContact[] = []
    for (let i = 0; i < ids.length; i += 50) {
      const r = await fetch(`https://api.xero.com/api.xro/2.0/Contacts?${new URLSearchParams({ IDs: ids.slice(i, i + 50).join(",") })}`, { headers: h })
      if (r.ok) contacts.push(...(((await r.json()) as { Contacts?: XeroContact[] }).Contacts ?? []))
    }
    return csvResponse(toCsv(mapXero(invoices, contacts)), "xero-unpaid-invoices.csv")
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Xero failed" }, { status: 502 })
  }
}
