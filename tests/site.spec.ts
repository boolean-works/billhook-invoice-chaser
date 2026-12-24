import { expect, test, type Page } from "@playwright/test"
import { audit, noSidewaysScroll, PAGES, ready, tapTargets } from "./helpers"

const APP = new Set(["/demo", "/invoices", "/outbox", "/ladder", "/import", "/dashboard"])

for (const path of PAGES) {
  test(`${path}: loads, one h1, no sideways scroll, 44px targets, WCAG 2.2 AA`, async ({ page }) => {
    await page.goto(path)
    if (APP.has(path)) await ready(page)
    await expect(page.locator("h1")).toHaveCount(1)
    await expect(page.getByText("Billhook is a Boolean Works product")).toBeVisible()
    await noSidewaysScroll(page)
    await tapTargets(page)
    await audit(page)
  })
}

async function sentCount(page: Page) {
  const t = await page.getByRole("heading", { name: /^Sent \(\d+\)$/ }).innerText()
  return Number(t.match(/\d+/)![0])
}

async function nextSend(page: Page) {
  await page.goto("/outbox")
  await ready(page)
  await expect(page.getByTestId("clock")).toContainText("Mon 1 Mar, 08:30")
  const before = await sentCount(page)
  await page.getByRole("button", { name: "Next send" }).click()
  await expect(page.getByTestId("clock")).toContainText("Mon 1 Mar, 10:00")
  await expect.poll(() => sentCount(page)).toBe(before + 14)
}

test("demo: Next send moves the clock to 10:00 and sends the 14 queued reminders, one per customer", async ({ page }) => {
  await page.goto("/demo")
  await ready(page)
  await expect(page.getByText("Next: 14 reminders at Mon 1 Mar, 10:00")).toBeVisible()
  await nextSend(page)
  const first = page.getByTestId("mail").first()
  await expect(first).toContainText("/pay/")
  // The state survives a reload (it lives in this browser).
  await page.reload()
  await ready(page)
  await expect(page.getByTestId("clock")).toContainText("Mon 1 Mar, 10:00")
  // And resets.
  await page.goto("/demo")
  await ready(page)
  await page.getByRole("button", { name: "Reset the demo" }).click()
  await expect(page.getByTestId("clock")).toContainText("Mon 1 Mar, 08:30")
})

test("pay link: paying as the customer settles the invoice and stops its reminders", async ({ page }) => {
  await nextSend(page)
  const mail = page.getByTestId("mail").first()
  await mail.getByRole("link", { name: "Pay now" }).click()
  await expect(page).toHaveURL(/\/pay\/[a-z0-9]+$/)
  const owed = await page.getByTestId("owed").innerText()
  expect(owed).toMatch(/^£[\d,]+\.\d\d$/)
  await noSidewaysScroll(page)
  await tapTargets(page)
  await audit(page)
  await page.getByRole("button", { name: /by card \(sandbox\)/ }).click()
  await expect(page.getByRole("status")).toContainText(`${owed} received`)
  await page.reload()
  await ready(page).catch(() => {})
  await expect(page.getByText("This invoice is already paid.")).toBeVisible()
})

test("query: the customer questions an invoice and its ladder pauses at once", async ({ page }) => {
  await nextSend(page)
  const mail = page.getByTestId("mail").nth(1)
  await mail.getByRole("button", { name: "Query the invoice" }).click()
  await mail.getByRole("button", { name: "Send reply" }).click()
  await expect(mail.getByRole("status")).toContainText("Query received")
  await expect(mail.getByText("Paused: query")).toBeVisible()
  await expect(mail.getByRole("link", { name: "Pay now" })).toHaveCount(0)
})

test("promise: a promise to pay pauses reminders until two days after the date", async ({ page }) => {
  await nextSend(page)
  const mail = page.getByTestId("mail").nth(2)
  await mail.getByRole("button", { name: "Promise to pay" }).click()
  await mail.getByLabel("Promised to pay by").fill("2027-03-12")
  await mail.getByRole("button", { name: "Send reply" }).click()
  await expect(mail.getByRole("status")).toContainText("reminders pause until two days after 2027-03-12")
  await expect(mail.getByText("Paused: promise")).toBeVisible()
})

test("ladder: a threatening template can't be saved; promotional wording neither", async ({ page }) => {
  await page.goto("/ladder")
  await ready(page)
  const save = page.getByRole("button", { name: "Save the ladder" })
  await expect(save).toBeEnabled()
  const body = page.getByTestId("step-d30").getByLabel("Email")
  const original = await body.inputValue()
  await body.fill(`${original}\nIf this isn't paid we will pass it to a debt collector.`)
  await expect(page.getByTestId("step-d30").getByRole("alert").first()).toContainText("debt collector")
  await expect(save).toBeDisabled()
  await body.fill(`${original}\nPS: 10% off your next job if you pay this week.`)
  await expect(page.getByTestId("step-d30").getByRole("alert").first()).toContainText("marketing")
  await expect(save).toBeDisabled()
  await body.fill(original)
  await expect(save).toBeEnabled()
})

test("invoices: a business customer's invoice shows statutory interest; a consumer's never does", async ({ page }) => {
  await page.goto("/invoices")
  await ready(page)
  await page.getByLabel("Find a customer or invoice").fill("Briar")
  await page.getByRole("button", { name: "INV-2111" }).click()
  const panel = page.getByTestId("interest-panel")
  await expect(panel.getByTestId("interest")).toContainText("£")
  await expect(panel.getByTestId("fixed")).toContainText("£70.00")
  await page.getByLabel("Find a customer or invoice").fill("Fiona")
  await page.getByRole("button", { name: "INV-2187" }).click()
  await expect(page.getByTestId("no-interest")).toBeVisible()
  await expect(page.getByTestId("interest")).toHaveCount(0)
})

test("calculator: 8% over Bank Rate plus the fixed sum for businesses; nothing for consumers", async ({ page }) => {
  await page.goto("/calculator")
  await page.getByLabel("Amount owed (£, including VAT)").fill("2,400.00")
  await page.getByLabel("Date it was due").fill("2026-11-30")
  await page.getByLabel("Paid on (or work out to)").fill("2027-01-29")
  await expect(page.getByTestId("calc-reason")).toContainText("between businesses")
  await page.getByText("Both of us are businesses (not a sale to a consumer)").click()
  // 60 days at 11.75% (3.75% Bank Rate on 30 June 2026 + 8): £2,400 × 0.1175 ÷ 365 × 60 = £46.36.
  await expect(page.getByTestId("interest")).toContainText("£46.36")
  await expect(page.getByTestId("fixed")).toContainText("£70.00")
  await expect(page.getByTestId("claim-total")).toContainText("£2,516.36")
})

test("import: the sample CSV imports 9 invoices and rejects 5 rows with reasons", async ({ page }) => {
  await page.goto("/import")
  await ready(page)
  await page.getByRole("button", { name: "Use the sample file" }).click()
  await expect(page.getByTestId("import-invoices")).toHaveText("9")
  await expect(page.getByTestId("import-rejected")).toHaveText("5")
  await expect(page.getByRole("region", { name: "Rejected rows" })).toContainText("Currency EUR")
  await page.getByRole("button", { name: "Import 9 invoices" }).click()
  await expect(page.getByRole("link", { name: "See the invoices" })).toBeVisible()
})

test("API: every adapter is off, and each endpoint refuses without its keys", async ({ request }) => {
  const h = await (await request.get("/api/health")).json()
  expect(h.ok).toBe(true)
  expect(Object.values(h.adapters).every((v) => v === false)).toBe(true)
  expect(JSON.stringify(h)).not.toMatch(/sk_|whsec_|re_[A-Za-z0-9]{8}/)
  const send = await request.post("/api/send", { data: { to: "someone@example.com", subject: "Invoice INV-1", body: "Pay at /pay/x", customerKind: "business" } })
  expect(send.status()).toBe(401)
  expect((await request.post("/api/stripe/checkout", { data: {} })).status()).toBe(503)
  expect((await request.post("/api/stripe/webhook", { data: "{}", headers: { "Stripe-Signature": "t=1,v1=00" } })).status()).toBe(503)
  for (const p of ["/api/xero/connect", "/api/xero/callback?code=x&state=y", "/api/quickbooks/connect", "/api/quickbooks/callback?code=x&state=y&realmId=1"]) {
    const r = await request.get(p, { maxRedirects: 0 })
    expect(r.status(), p).toBe(503)
  }
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toContain("Disallow: /api/")
  expect(robots).toContain("Disallow: /pay/")
})
