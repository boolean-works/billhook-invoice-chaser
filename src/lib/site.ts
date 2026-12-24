/** Each Vercel project gets its own production URL, so the canonical origin comes from Vercel when it's there. */
export const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://billhook-invoice-chaser.vercel.app"
export const PRODUCT = "Billhook"
export const CHECKED = "24 December 2026"
