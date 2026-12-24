"use client"

import { Button, Collapse } from "@blueprintjs/core"
import { CrossIcon, MenuIcon } from "@blueprintjs/icons"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense, useState } from "react"
import { BrandMark } from "./brand"

export const NAV = [
  { href: "/demo", label: "Demo" },
  { href: "/invoices", label: "Invoices" },
  { href: "/outbox", label: "Outbox" },
  { href: "/ladder", label: "Reminder ladder" },
  { href: "/import", label: "Import" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/calculator", label: "Interest calculator" },
  { href: "/how-it-works", label: "How it works" },
]

function Links({ current, onPick }: { current?: string; onPick?: () => void }) {
  return NAV.map((n) => {
    const on = current === n.href
    return (
      <Link key={n.href} href={n.href} onClick={onPick} aria-current={on ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-md px-3 text-[0.95rem] font-semibold ${on ? "bg-hazel-soft text-hazel-dark" : "text-ink hover:bg-hazel-soft/60"}`}>
        {n.label}
      </Link>
    )
  })
}
function CurrentLinks(props: { onPick?: () => void }) {
  const path = usePathname()
  return <Links current={path} {...props} />
}

/** The highlighted link needs the path, which is only known per request, so it sits in its own Suspense boundary. */
export function Header() {
  const [open, setOpen] = useState(false)
  return (
    <header className="border-b border-rule bg-card">
      <div className="wrap flex items-center justify-between gap-3 py-2">
        <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Billhook home">
          <BrandMark />
          <span className="display text-[1.4rem] font-bold text-ink">Billhook</span>
        </Link>
        <nav aria-label="Main" className="hidden xl:flex xl:gap-0.5">
          <Suspense fallback={<Links />}><CurrentLinks /></Suspense>
        </nav>
        <Button className="xl:hidden" variant="minimal" size="large" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
          icon={open ? <CrossIcon /> : <MenuIcon />} onClick={() => setOpen((o) => !o)} />
      </div>
      <Collapse isOpen={open} keepChildrenMounted>
        <nav id="mobile-nav" aria-label="Main" className="wrap grid gap-0.5 pb-3 xl:hidden">
          <Suspense fallback={<Links onPick={() => setOpen(false)} />}><CurrentLinks onPick={() => setOpen(false)} /></Suspense>
        </nav>
      </Collapse>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="site-foot mt-14 border-t border-rule bg-card">
      <div className="wrap py-7 text-[0.95rem] text-ink-2">
        <p className="mb-1.5">Billhook is a Boolean Works product · <a href="https://booleanworks.com">booleanworks.com</a></p>
        <p>Business details shown are sample content. The joinery business, its customers and their invoices are fictional; phone numbers are from Ofcom&apos;s range reserved for drama, and every email address is @example.com. Nothing here is legal advice.</p>
      </div>
    </footer>
  )
}
