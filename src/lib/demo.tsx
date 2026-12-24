"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { DEMO_START } from "@/engine/business"
import { advance, commit, fold, RuleError, type Ids, type State } from "@/engine/engine"
import type { Ev } from "@/engine/types"
import { seed } from "@/engine/seed"
import { SEED_VERSION } from "@/engine/version"

/**
 * The demo runs in the browser: the sample history (built by the same engine, from a fixed seed) plus whatever this
 * visitor does, kept in localStorage. The clock only moves when the visitor moves it. Nothing leaves the browser.
 */
type Saved = { v: string; clock: number; visitor: Ev[] }
const KEY = "billhook-demo"

const rand = (n: number) => { const a = crypto.getRandomValues(new Uint8Array(n)); return Array.from(a, (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("") }
export const visitorIds: Ids = { id: (p) => `${p}-${rand(10)}`, token: () => rand(12) }

export type ActResult = { ok: true; events: Ev[] } | { ok: false; error: string }

export interface Demo {
  ready: boolean
  failed: boolean
  state: State | null
  events: Ev[]
  seedCount: number
  now: number
  visitorCount: number
  version: number
  act: (cmd: (s: State, now: number, ids: Ids) => Ev[]) => ActResult
  moveTo: (t: number) => Ev[]
  reset: () => void
}

const Ctx = createContext<Demo | null>(null)

type World = { seed: Ev[]; state: State; log: Ev[]; visitor: Ev[]; clock: number }
type Snap = Pick<Demo, "state" | "events" | "seedCount" | "now" | "visitorCount" | "version">

export function DemoProvider({ children }: { children: ReactNode }) {
  // The world is mutable and lives in a ref; React renders from a snapshot taken after every change.
  const world = useRef<World | null>(null)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [failed, setFailed] = useState(false)

  const publish = useCallback(() => {
    const x = world.current
    if (!x) return
    try { localStorage.setItem(KEY, JSON.stringify({ v: SEED_VERSION, clock: x.clock, visitor: x.visitor } satisfies Saved)) } catch { /* private mode or full: the demo still works for this visit */ }
    setSnap((p) => ({ state: x.state, events: x.log, seedCount: x.seed.length, now: x.clock, visitorCount: x.visitor.length, version: (p?.version ?? 0) + 1 }))
  }, [])

  // The seed ships with the page and runs once the page has painted.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const events = seed().events
        let saved: Saved | null = null
        try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null") } catch { saved = null }
        if (!saved || saved.v !== SEED_VERSION) saved = null
        const log = [...events, ...(saved?.visitor ?? [])]
        world.current = { seed: events, state: fold(log), log, visitor: [...(saved?.visitor ?? [])], clock: saved?.clock ?? DEMO_START }
        publish()
      } catch (e) {
        console.error(e)
        setFailed(true)
      }
    }, 0)
    return () => clearTimeout(id)
  }, [publish])

  const act = useCallback((cmd: (s: State, now: number, ids: Ids) => Ev[]): ActResult => {
    const x = world.current
    if (!x) return { ok: false, error: "The sample business is still loading." }
    try {
      const evs = commit(x.state, x.log, cmd(x.state, x.clock, visitorIds))
      x.visitor.push(...evs)
      publish()
      return { ok: true, events: evs }
    } catch (e) {
      if (e instanceof RuleError) return { ok: false, error: e.message }
      console.error(e)
      return { ok: false, error: "Something went wrong. Try resetting the demo." }
    }
  }, [publish])

  const moveTo = useCallback((t: number) => {
    const x = world.current
    if (!x || t <= x.clock) return []
    const evs = advance(x.state, x.clock, t, x.log, visitorIds)
    x.visitor.push(...evs)
    x.clock = t
    publish()
    return evs
  }, [publish])

  const reset = useCallback(() => {
    const x = world.current
    try { localStorage.removeItem(KEY) } catch { /* ignore */ }
    if (!x) return
    x.log = [...x.seed]
    x.state = fold(x.log)
    x.visitor = []
    x.clock = DEMO_START
    publish()
  }, [publish])

  const value: Demo = {
    ready: !!snap, failed, state: snap?.state ?? null, events: snap?.events ?? [], seedCount: snap?.seedCount ?? 0, now: snap?.now ?? DEMO_START,
    visitorCount: snap?.visitorCount ?? 0, version: snap?.version ?? 0, act, moveTo, reset,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useDemo() {
  const d = useContext(Ctx)
  if (!d) throw new Error("useDemo outside DemoProvider")
  return d
}

/** Message bodies store links as {origin}/…; show them with this site's own address. */
export function withOrigin(text: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin
  return text.replaceAll("{origin}", origin)
}
