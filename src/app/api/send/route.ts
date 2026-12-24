import { connection } from "next/server"
import { z } from "zod"
import { checkRendered } from "@/engine/templates"
import { adapters, isAdmin, sendEmail, verifiedRecipient } from "@/lib/adapters"
import { clientIp, overLimit } from "@/lib/rate-limit"

const Body = z.object({
  to: z.email().max(200),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(6000),
  customerKind: z.enum(["business", "consumer"]),
})

/**
 * Sends one real reminder through Resend. Off unless the adapter's keys are set; even then it needs the admin token,
 * the recipient must be on the verified list, and the text must pass the same checks as the ladder editor.
 * The public demo never calls this.
 */
export async function POST(req: Request) {
  await connection()
  if (overLimit(`send:${clientIp(req)}`, 10)) return Response.json({ error: "Too many requests" }, { status: 429 })
  if (!isAdmin(req)) return Response.json({ error: "Admin token required" }, { status: 401 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 })
  const b = parsed.data
  if (!adapters.email()) return Response.json({ error: "Email adapter is off" }, { status: 503 })
  if (!verifiedRecipient(b.to)) return Response.json({ error: "Recipient is not on the verified list" }, { status: 403 })
  const bad = checkRendered(b.subject, b.body, b.customerKind)
  if (bad) return Response.json({ error: bad }, { status: 422 })
  try {
    return Response.json({ ok: true, id: await sendEmail(b.to, b.subject, b.body) })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Send failed" }, { status: 502 })
  }
}
