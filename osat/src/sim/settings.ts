import { DAILY_TARGET, HOURS, OEE_PLAN, PROCESSES, type ProcId } from '../data/processes'

/**
 * User simulation settings (edited on the Settings page, saved in the browser).
 *
 * - UPH: effective units per hour per tool. Lot process time scales with 1 / UPH.
 * - OEE: availability × performance × quality. It sets the tool speed factor and how often alarms stop the tool.
 * - Yield: good units out / units in at the step. Counted output and line output scale with it.
 * - Transport speeds: top speeds of the vehicles, m/s.
 */
export interface MachineSetting {
  uph: number
  /** 0..1 */
  oee: number
  /** 0..1 */
  yield: number
}

export interface TransportSetting {
  /** OHT top speed with a carrier or going to a pick-up. */
  ohtLoaded: number
  /** OHT top speed while free (cruising the loop). */
  ohtEmpty: number
  /** Overhead conveyor belt speed. */
  conv: number
  /** Conveyor lift up/down speed at the ports. */
  convLift: number
  /** ARV (AMR) driving speed. */
  arv: number
}

/** Per-tool override. Absent = tool on, OEE from its machine type. */
export interface ToolSetting {
  off?: boolean
  /** 0..1; absent = machine type OEE. */
  oee?: number
}

export interface SimSettings {
  machines: Record<ProcId, MachineSetting>
  transport: TransportSetting
  /** Keyed by tool id (e.g. WB-07). */
  tools: Record<string, ToolSetting>
}

const DEFAULT_YIELD: Record<ProcId, number> = {
  sort: 0.954, grind: 0.9998, saw: 0.9995, da: 0.9995, wb: 0.999, mold: 0.9995,
  mark: 0.9999, pkgsaw: 0.999, test: 0.9886, fvi: 0.998, tnr: 0.9999,
}

export const DEFAULT_SETTINGS: SimSettings = {
  machines: Object.fromEntries(PROCESSES.map(p => [p.id, { uph: p.uph, oee: OEE_PLAN, yield: DEFAULT_YIELD[p.id] }])) as Record<ProcId, MachineSetting>,
  transport: { ohtLoaded: 4.5, ohtEmpty: 2.2, conv: 1.2, convLift: 0.7, arv: 1.5 },
  tools: {},
}

/** Machine setting of one tool: its type values with the tool's own OEE if set. */
export function toolMachine(s: SimSettings, id: string, proc: ProcId): MachineSetting {
  const m = s.machines[proc]
  const o = s.tools[id]?.oee
  return o === undefined ? m : { ...m, oee: o }
}

export const isOff = (s: SimSettings, id: string) => !!s.tools[id]?.off

/** Write a tool override, dropping empty entries so the saved data stays small. */
export function setTool(s: SimSettings, id: string, patch: ToolSetting) {
  const t: ToolSetting = { ...s.tools[id], ...patch }
  if (!t.off) delete t.off
  if (t.oee === undefined) delete t.oee
  if (Object.keys(t).length) s.tools[id] = t
  else delete s.tools[id]
}

/** Allowed ranges for input checks. */
export const LIMITS = {
  uph: [1, 1_000_000],
  oee: [0.05, 1],
  yield: [0.5, 1],
  speed: [0.1, 10],
} as const

const KEY = 'osat.simSettings.v1'

export function cloneSettings(s: SimSettings): SimSettings {
  return JSON.parse(JSON.stringify(s)) as SimSettings
}

/** Saved settings merged over the defaults (missing or bad values fall back to the default). */
export function loadSettings(): SimSettings {
  const out = cloneSettings(DEFAULT_SETTINGS)
  try {
    if (typeof localStorage === 'undefined') return out
    const raw = localStorage.getItem(KEY)
    if (!raw) return out
    const saved = JSON.parse(raw) as Partial<SimSettings>
    for (const p of PROCESSES) {
      const m = saved.machines?.[p.id]
      if (!m) continue
      for (const k of ['uph', 'oee', 'yield'] as const) if (Number.isFinite(m[k])) out.machines[p.id][k] = m[k]
    }
    const t = saved.transport
    if (t) for (const k of Object.keys(out.transport) as (keyof TransportSetting)[]) if (Number.isFinite(t[k])) out.transport[k] = t[k]
    for (const [id, ts] of Object.entries(saved.tools ?? {})) {
      if (!ts || typeof ts !== 'object') continue
      setTool(out, id, { off: ts.off === true || undefined, oee: Number.isFinite(ts.oee) ? ts.oee : undefined })
    }
  } catch {
    // storage blocked or corrupt: use the defaults
  }
  return out
}

export function saveSettings(s: SimSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}

/** Short key for caching what-if results per settings. */
export function settingsKey(s: SimSettings) {
  const str = JSON.stringify(s)
  let h = 0
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** Line yield: product of all step yields. */
export function lineYield(s: SimSettings) {
  return PROCESSES.reduce((a, p) => a * s.machines[p.id].yield, 1)
}

/** Line output factor against the default settings (1 = the plan's yield). */
export function yieldFactor(s: SimSettings) {
  return lineYield(s) / lineYield(DEFAULT_SETTINGS)
}

/** Assumed availability share of OEE at the plan; the rest of OEE / yield is the tool speed factor. */
const AVAIL_REF = 0.9

/** Mean speed factor (performance) of a tool for its OEE and yield, at most 0.99. */
export function perfFor(m: MachineSetting) {
  return Math.min(0.99, m.oee / (m.yield * AVAIL_REF))
}

/**
 * Alarm interval factor against the plan OEE: the loss ratio (1 − OEE) / OEE sets how often a tool stops.
 * OEE 85 % → 1×, 95 % → ~3.4× longer between alarms, 60 % → ~0.26×.
 */
export function alarmGapFactor(m: MachineSetting) {
  const loss = (o: number) => (1 - o) / o
  return Math.max(0.1, Math.min(20, loss(OEE_PLAN) / Math.max(1e-3, loss(Math.min(0.999, m.oee)))))
}

/** Tools needed for the daily target at these settings (good units). */
export function requiredFor(m: MachineSetting) {
  return DAILY_TARGET / (m.uph * HOURS * m.oee)
}

/** Daily capacity of one tool, good units. */
export function toolCapacity(m: MachineSetting) {
  return m.uph * HOURS * m.oee * m.yield
}

/** Daily capacity of a zone's tools that are on (each with its own OEE), good units. */
export function zoneCapacity(s: SimSettings, proc: ProcId, ids: string[]) {
  return ids.reduce((a, id) => a + (isOff(s, id) ? 0 : toolCapacity(toolMachine(s, id, proc))), 0)
}
