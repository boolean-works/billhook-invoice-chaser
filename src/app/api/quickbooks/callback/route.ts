import { connection } from "next/server"
import { mapQbo, toCsv, type QboInvoice } from "@/lib/accounting"
import { adapters, env } from "@/lib/adapters"
import { checkState, csvResponse } from "@/lib/oauth"
import { clientIp, overLimit } from "@/lib/rate-limit"

/**
 * Intuit sends the user back here with a code and the company's realmId. Read invoices with a balance and hand back a
 * CSV for the import page. Nothing is stored. Unverified: not run against a live QuickBooks company.
 * minorversion=75: Intuit retired 1 to 74 on 1 August 2025.
 */
export async function GET(req: Request) {
  await connection()
  if (overLimit(`qbo:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!adapters.quickbooks()) return Response.json({ error: "QuickBooks connector is off" }, { status: 503 })
  if (!checkState(req)) return Response.json({ error: "State check failed" }, { status: 400 })
  const sp = new URL(req.url).searchParams
  const code = sp.get("code"), realm = sp.get("realmId")
  if (!code || !realm || !/^\d+$/.test(realm)) return Response.json({ error: "No code or company" }, { status: 400 })
  const base = env("QBO_ENVIRONMENT") === "production" ? "https://quickbooks.api.intuit.com" : "https://sandbox-quickbooks.api.intuit.com"
  try {
    const tok = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${env("QBO_CLIENT_ID")}:${env("QBO_CLIENT_SECRET")}`)}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: env("QBO_REDIRECT_URI") }),
    })
    if (!tok.ok) throw new Error(`Intuit token ${tok.status}`)
    const { access_token } = (await tok.json()) as { access_token: string }
    const invoices: QboInvoice[] = []
    for (let start = 1; start < 5000; start += 1000) {
      const query = `select * from Invoice where Balance > '0' startposition ${start} maxresults 1000`
      const r = await fetch(`${base}/v3/company/${realm}/query?${new URLSearchParams({ query, minorversion: "75" })}`, { headers: { Authorization: `Bearer ${access_token}`, Accept: "application/json" } })
      if (!r.ok) throw new Error(`QuickBooks query ${r.status}`)
      const batch = ((await r.json()) as { QueryResponse?: { Invoice?: QboInvoice[] } }).QueryResponse?.Invoice ?? []
      invoices.push(...batch)
      if (batch.length < 1000) break
    }
    return csvResponse(toCsv(mapQbo(invoices)), "quickbooks-unpaid-invoices.csv")
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "QuickBooks failed" }, { status: 502 })
  }
}
