export { pounds } from "@/engine/templates"
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`
export const STEP_LABEL = { before: "Heads-up (before due)", due: "Due today", d7: "7 days late", d14: "14 days late", d30: "30 days late" } as const
