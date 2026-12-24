/**
 * Screenshots and cover images, from a running site. Take them from the live site so the frames show its address.
 *   BASE_URL=https://billhook-invoice-chaser.vercel.app pnpm shots
 *   pnpm shots compose     (re-compose covers from existing screenshots)
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test"
import { copyFile, mkdir } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3996"
const HOST = "billhook-invoice-chaser.vercel.app"
const ROOT = process.cwd()
const OUT = path.join(ROOT, "screenshots")
const UPWORK = path.join(ROOT, "upwork")

async function go(page: Page, url: string) {
  await page.goto(BASE + url, { waitUntil: "domcontentloaded" })
  await page.getByRole("heading", { level: 1 }).first().waitFor()
  await page.waitForLoadState("networkidle").catch(() => {})
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *{caret-color:transparent!important}" })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}
const ready = async (page: Page) => {
  const b = page.getByRole("button", { name: "+1 hour" }).first()
  await b.waitFor({ state: "visible" })
  await page.waitForFunction(() => { const x = [...document.querySelectorAll("button")].find((e) => e.textContent === "+1 hour"); return x && !x.disabled })
}
const shot = async (page: Page, name: string) => { await page.mouse.move(0, 0); await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log("  ✓", name) }
async function scrollTo(page: Page, selector: string, offset = 24) {
  await page.locator(selector).first().evaluate((el, o) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o), offset)
  await page.waitForTimeout(300)
}
async function reset(page: Page) {
  await go(page, "/demo")
  await ready(page)
  await page.getByRole("button", { name: "Reset the demo" }).click()
  await page.getByTestId("clock").filter({ hasText: "08:30" }).waitFor()
}
/** Send Monday's 10:00 batch, then query the second reminder as the customer. */
async function sendAndQuery(page: Page) {
  await go(page, "/outbox")
  await ready(page)
  await page.getByRole("button", { name: "Next send" }).click()
  await page.getByTestId("clock").filter({ hasText: "10:00" }).waitFor()
  const card = page.getByTestId("mail").nth(1)
  await card.getByRole("button", { name: "Query the invoice" }).click()
  await card.getByLabel("Their reply").fill("Hi Morag, the snagging list from the handover still isn't done. Can we sort that before we pay?")
  await card.getByRole("button", { name: "Send reply" }).click()
  await card.getByText("Query received").waitFor()
}

async function desktop(browser: Browser) {
  console.log("desktop")
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "desktop-home")
  await reset(page)
  await scrollTo(page, "h1", 250)
  await shot(page, "desktop-demo")
  await sendAndQuery(page)
  await scrollTo(page, "#sent", 24)
  await shot(page, "desktop-outbox")
  await page.getByTestId("mail").first().getByRole("link", { name: "Pay now" }).click()
  await page.getByTestId("owed").waitFor()
  await page.waitForTimeout(300)
  await shot(page, "desktop-pay")
  await go(page, "/ladder")
  await ready(page)
  const body = page.getByTestId("step-d30").getByLabel("Email")
  await body.fill(`${await body.inputValue()}\nIf this isn't paid by Friday we'll pass it to a debt collector.`)
  await scrollTo(page, '[data-testid="step-d30"]', 24)
  await shot(page, "desktop-ladder-check")
  await go(page, "/invoices")
  await ready(page)
  await page.getByLabel("Find a customer or invoice").fill("Briar")
  await page.getByRole("button", { name: "INV-2111" }).click()
  await scrollTo(page, "#invoice-detail", 24)
  await shot(page, "desktop-invoice-interest")
  await go(page, "/import")
  await ready(page)
  await page.getByRole("button", { name: "Use the sample file" }).click()
  await scrollTo(page, "#step3", 24)
  await shot(page, "desktop-import")
  await reset(page)
  await go(page, "/dashboard")
  await ready(page)
  await scrollTo(page, "h1", 250)
  await shot(page, "desktop-dashboard")
  await go(page, "/calculator")
  await page.getByText("Both of us are businesses (not a sale to a consumer)").click()
  await page.getByLabel("Paid on (or work out to)").fill("2027-01-29")
  await page.getByTestId("interest").waitFor()
  await shot(page, "desktop-calculator")
  await ctx.close()
}

const phoneCtx: BrowserContextOptions = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
}

async function mobile(browser: Browser) {
  console.log("mobile")
  const ctx = await browser.newContext(phoneCtx)
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "mobile-home")
  await reset(page)
  await sendAndQuery(page)
  await scrollTo(page, "#sent", 16)
  await shot(page, "mobile-outbox")
  await page.getByTestId("mail").first().getByRole("link", { name: "Pay now" }).click()
  await page.getByTestId("owed").waitFor()
  await page.waitForTimeout(300)
  await shot(page, "mobile-pay")
  await go(page, "/invoices")
  await ready(page)
  await page.getByLabel("Find a customer or invoice").fill("Briar")
  await page.getByRole("button", { name: "INV-2111" }).click()
  await scrollTo(page, "#invoice-detail", 16)
  await shot(page, "mobile-invoice")
  await reset(page)
  await ctx.close()
}

async function compose(browser: Browser) {
  console.log("compose")
  const html = pathToFileURL(path.join(ROOT, "scripts", "cover.html")).href
  const frame = (shot: string, code: string, title: string, sub: string, out: string, url: string) =>
    ({ mode: "frame", out: path.join(UPWORK, out), w: 1600, h: 1200, q: { shot, code, title, sub, url: `${HOST}${url}` } })
  const jobs: { mode: string; out: string; w: number; h: number; q?: Record<string, string> }[] = [
    { mode: "cover", out: path.join(OUT, "cover.png"), w: 1600, h: 1200 },
    { mode: "og", out: path.join(ROOT, "public", "og.png"), w: 1200, h: 630 },
    frame("desktop-outbox", "02", "A pay-now link in every reminder, and a reply pauses the ladder",
      "Monday's 10:00 batch in the outbox. The customer who queried their invoice is paused straight away; nobody gets a second email until it's resolved. Sandbox: nothing is emailed.", "02-outbox.png", "/outbox"),
    frame("desktop-ladder-check", "03", "Friendly first, firm at the end, never threatening",
      "Five editable steps from three days before the due date to thirty days after. Mentions of debt collectors, court or credit records are refused before the ladder can be saved.", "03-ladder.png", "/ladder"),
    frame("desktop-invoice-interest", "04", "Statutory late-payment interest, for business customers only",
      "8% over the Bank Rate in force, from the day after the due date, plus the £40, £70 or £100 fixed sum. Consumers never see it. Shown to the business; never added on its own.", "04-interest.png", "/invoices"),
    frame("desktop-import", "05", "Import an aged-debtors CSV, with every broken row listed",
      "Columns matched automatically, including Xero and QuickBooks export names. Bad dates, foreign currency and missing totals stay out with their reason. The file never leaves the browser.", "05-import.png", "/import"),
    { mode: "phones", out: path.join(UPWORK, "06-mobile.png"), w: 1600, h: 1200,
      q: { shots: "mobile-outbox,mobile-pay,mobile-invoice", code: "06", title: "Works on a phone, for the business and the customer",
        sub: "The outbox, the customer's pay page and an invoice with its interest worked out, at 390px with 44px tap targets and no sideways scrolling." } },
    frame("desktop-dashboard", "07", "What's owed, how late, and how fast it comes in",
      "Aged debt, days sales outstanding and median days late, each with its formula on the page. Eight weeks simulated through the real engine at stated rates: not a client result.", "07-dashboard.png", "/dashboard"),
  ]
  for (const job of jobs) {
    const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${html}?${new URLSearchParams({ mode: job.mode, ...(job.q ?? {}) })}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    await page.waitForTimeout(500)
    await page.screenshot({ path: job.out })
    await ctx.close()
    console.log("  ✓", path.relative(ROOT, job.out))
  }
  await copyFile(path.join(OUT, "cover.png"), path.join(UPWORK, "01-cover.png"))
}

async function main() {
  const only = process.argv[2]
  await mkdir(OUT, { recursive: true })
  await mkdir(UPWORK, { recursive: true })
  const browser = await chromium.launch()
  if (!only || only === "screens") { await desktop(browser); await mobile(browser) }
  if (!only || only === "compose") await compose(browser)
  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
