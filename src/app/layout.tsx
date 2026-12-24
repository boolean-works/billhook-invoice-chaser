import type { Metadata, Viewport } from "next"
import { Archivo, Overpass_Mono, Zilla_Slab } from "next/font/google"
import { Footer, Header } from "@/components/chrome"
import { SITE } from "@/lib/site"
import "./globals.css"

const zilla = Zilla_Slab({ subsets: ["latin"], variable: "--font-zilla", display: "swap", weight: ["600", "700"] })
const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" })
const mono = Overpass_Mono({ subsets: ["latin"], variable: "--font-overpass-mono", display: "swap", weight: ["400", "600"] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Billhook · Get paid for work you've already done", template: "%s · Billhook" },
  description: "Invoice chasing for UK small businesses: a polite reminder ladder with a pay-now link in every email, pauses for queries and promises to pay, statutory late-payment interest worked out for business customers only, and aged debt and DSO computed from every payment.",
  openGraph: { type: "website", siteName: "Billhook", images: ["/og.png"], locale: "en_GB" },
  icons: { icon: "/icon.svg" },
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1d2521" }

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${zilla.variable} ${archivo.variable} ${mono.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-card focus:px-3 focus:py-2">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  )
}
