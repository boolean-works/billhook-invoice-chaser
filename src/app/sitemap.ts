import type { MetadataRoute } from "next"
import { SITE } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/calculator", "/how-it-works", "/demo", "/invoices", "/outbox", "/ladder", "/import", "/dashboard"].map((p) => ({ url: `${SITE}${p}`, changeFrequency: "monthly", priority: p === "" ? 1 : p === "/calculator" ? 0.9 : 0.7 }))
}
