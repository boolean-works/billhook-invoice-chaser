import type { ReactNode } from "react"
import { DemoProvider } from "@/lib/demo"

export default function PayLayout({ children }: { children: ReactNode }) {
  return <DemoProvider>{children}</DemoProvider>
}
