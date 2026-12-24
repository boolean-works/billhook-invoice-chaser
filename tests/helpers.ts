import { expect, type Page } from "@playwright/test"
import axe from "axe-core"

export const PAGES = ["/", "/demo", "/invoices", "/outbox", "/ladder", "/import", "/dashboard", "/calculator", "/how-it-works"]

export async function noSidewaysScroll(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(sw, "page scrolls sideways").toBeLessThanOrEqual(cw)
}

/** Buttons, form controls and stand-alone links must be at least 44px tall; links inside sentences are exempt (WCAG 2.5.8 inline exception). */
export async function tapTargets(page: Page) {
  const small = await page.locator("body").evaluate((root) => {
    const out: string[] = []
    for (const el of root.querySelectorAll<HTMLElement>("button, a, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, [role=button], [role=tab]")) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (getComputedStyle(el).visibility === "hidden" || el.closest("[aria-hidden=true], [hidden]")) continue
      if (el.tagName === "A" && el.closest("p, li, td, dd, figcaption") ) continue
      if (el.classList.contains("skip") || el.classList.contains("sr-only")) continue
      if (r.height < 44 - 0.5) out.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute("aria-label") || el.id).slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return out
  })
  expect(small, "tap targets under 44px").toEqual([])
}

export async function audit(page: Page) {
  await page.addScriptTag({ content: axe.source })
  const v = await page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (d: Document, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }
    const r = await w.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })
    const bp = await w.axe.run(document, { runOnly: { type: "rule", values: ["heading-order", "empty-heading", "page-has-heading-one", "landmark-one-main", "region", "landmark-unique"] } })
    return [...r.violations, ...bp.violations].map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)
  })
  expect(v, "WCAG 2.2 AA and structural violations").toEqual([])
}

/** Wait until the sample business has loaded in the browser. */
export async function ready(page: Page) {
  await expect(page.getByRole("button", { name: "+1 hour" }).first()).toBeEnabled({ timeout: 15_000 })
}
