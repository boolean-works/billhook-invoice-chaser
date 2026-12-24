import { randomBytes } from "node:crypto"
import { env, same } from "./adapters"

/**
 * The OAuth state check shared by the Xero and QuickBooks connectors. Connecting is admin-only (the admin token goes
 * in ?key= once); the state is a random value in a short-lived, httpOnly cookie, compared in constant time on return.
 */
export const STATE_COOKIE = "ts_oauth_state"

export function startState(req: Request): { ok: true; state: string; cookie: string } | { ok: false; res: Response } {
  const key = new URL(req.url).searchParams.get("key") ?? ""
  const want = env("BILLHOOK_ADMIN_TOKEN")
  if (!want || !same(key, want)) return { ok: false, res: Response.json({ error: "Admin token required" }, { status: 401 }) }
  const state = randomBytes(24).toString("base64url")
  return { ok: true, state, cookie: `${STATE_COOKIE}=${state}; Path=/api; Max-Age=600; HttpOnly; Secure; SameSite=Lax` }
}

export function checkState(req: Request): boolean {
  const got = new URL(req.url).searchParams.get("state") ?? ""
  const cookie = req.headers.get("cookie")?.split(";").map((c) => c.trim().split("=")).find(([k]) => k === STATE_COOKIE)?.[1] ?? ""
  return !!got && !!cookie && same(got, cookie)
}

export const clearState = `${STATE_COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Lax`

export function csvResponse(csv: string, name: string) {
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store", "Set-Cookie": clearState } })
}
