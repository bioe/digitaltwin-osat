import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { DAILY_TARGET, MODE_LABEL, PROCESSES, PROC_BY_ID, type ProcId, type ProcessDef } from '../data/processes'
import {
  DEFAULT_SETTINGS, LIMITS, cloneSettings, isOff, lineYield, requiredFor, saveSettings, setTool, toolCapacity, toolMachine, yieldFactor, zoneCapacity,
  type MachineSetting, type SimSettings, type TransportSetting,
} from '../sim/settings'
import { BASE_CONFIG, world } from '../sim/world'
import { useUI } from '../store'
import { fmt } from './bits'

// ------------------------------------------------------------------ sheet model
type Kind = 'text' | 'int' | 'pct' | 'num' | 'bool'

interface Col<R> {
  title: string
  w: number
  kind: Kind
  /** Value shown (number or text). */
  get: (r: R, s: SimSettings) => number | string
  /** Editable cells write here (value already parsed: fraction for pct). */
  set?: (r: R, s: SimSettings, v: number) => void
  /** Default value, for the changed-cell marker and tooltip. */
  def?: (r: R) => number
  /** Delete key: remove the override (else Delete writes the default). */
  clear?: (r: R, s: SimSettings) => void
  limits?: readonly [number, number]
  dec?: number
  /** Highlight a computed cell (e.g. over capacity). */
  warn?: (r: R, s: SimSettings) => boolean
  hint?: string
}

interface Sheet<R> {
  name: string
  rows: R[]
  cols: Col<R>[]
  /** Read-only summary row under the data. */
  total?: (s: SimSettings) => (string | number)[]
  note: string
}

const mach = (r: ProcessDef, s: SimSettings): MachineSetting => s.machines[r.id]
const defM = (r: ProcessDef) => DEFAULT_SETTINGS.machines[r.id]

/** Production tools in layout order, and the tool ids of each zone. */
interface TRow {
  id: string
  proc: ProcId
}
const TOOLS: TRow[] = world.tools.filter(t => !t.aux).map(t => ({ id: t.id, proc: t.proc }))
const IDS = Object.fromEntries(PROCESSES.map(p => [p.id, TOOLS.filter(t => t.proc === p.id).map(t => t.id)])) as Record<ProcId, string[]>
const activeOf = (s: SimSettings, proc: ProcId) => IDS[proc].filter(id => !isOff(s, id)).length
const capOf = (s: SimSettings, proc: ProcId) => zoneCapacity(s, proc, IDS[proc])
/** Mean OEE of the tools that are on (type OEE if none). */
const avgOee = (s: SimSettings, proc: ProcId) => {
  const on = IDS[proc].filter(id => !isOff(s, id))
  return on.length ? on.reduce((a, id) => a + toolMachine(s, id, proc).oee, 0) / on.length : s.machines[proc].oee
}

/** Tools needed for the target at the active tools' average OEE. */
const requiredOf = (s: SimSettings, proc: ProcId) => requiredFor({ ...s.machines[proc], oee: avgOee(s, proc) })
/** Daily target / capacity (shown as 999 % when every tool is off). */
const loadOf = (s: SimSettings, proc: ProcId) => (capOf(s, proc) ? DAILY_TARGET / capOf(s, proc) : 9.99)

const MACHINES: Sheet<ProcessDef> = {
  name: 'Machines',
  rows: PROCESSES,
  note: 'UPH sets the lot process time. OEE sets the speed factor and how often alarms stop a tool. Yield scales counted good units and line output. Edit the white cells; grey cells are calculated.',
  cols: [
    { title: 'Step', w: 54, kind: 'text', get: r => r.short },
    { title: 'Process', w: 190, kind: 'text', get: r => r.name },
    { title: 'Machine type', w: 250, kind: 'text', get: r => r.toolName },
    { title: 'Installed', w: 80, kind: 'int', get: r => IDS[r.id].length, hint: 'Tools in the layout' },
    {
      title: 'Active', w: 72, kind: 'int', limits: [0, 99],
      get: (r, s) => activeOf(s, r.id), def: r => IDS[r.id].length,
      // keep the first n tools on, switch the rest off (per tool on the Equipment sheet)
      set: (r, s, v) => IDS[r.id].forEach((id, i) => setTool(s, id, { off: i >= Math.min(Math.round(v), IDS[r.id].length) || undefined })),
      warn: (r, s) => activeOf(s, r.id) === 0,
      hint: 'Tools switched on. Lower it to switch tools off (the last ones first)',
    },
    {
      title: 'UPH / tool', w: 110, kind: 'int', limits: LIMITS.uph,
      get: (r, s) => mach(r, s).uph, set: (r, s, v) => (s.machines[r.id].uph = Math.round(v)), def: r => defM(r).uph,
      hint: 'Effective units per hour per tool',
    },
    {
      title: 'OEE %', w: 84, kind: 'pct', dec: 1, limits: LIMITS.oee,
      get: (r, s) => mach(r, s).oee, set: (r, s, v) => (s.machines[r.id].oee = v), def: r => defM(r).oee,
      hint: 'Type OEE (availability × performance × quality). Tools without their own OEE on the Equipment sheet use it',
    },
    { title: 'Avg OEE %', w: 92, kind: 'pct', dec: 1, get: (r, s) => avgOee(s, r.id), hint: 'Mean OEE of the active tools (with per-tool values)' },
    {
      title: 'Yield %', w: 84, kind: 'pct', dec: 2, limits: LIMITS.yield,
      get: (r, s) => mach(r, s).yield, set: (r, s, v) => (s.machines[r.id].yield = v), def: r => defM(r).yield,
      hint: 'Good units out / units in',
    },
    { title: 'Required tools', w: 116, kind: 'num', dec: 1, get: (r, s) => requiredOf(s, r.id), warn: (r, s) => requiredOf(s, r.id) > activeOf(s, r.id), hint: `Tools for ${fmt(DAILY_TARGET)} units/day, 22 h, at the average OEE` },
    { title: 'Capacity / day', w: 124, kind: 'int', get: (r, s) => capOf(s, r.id), hint: 'Good units per day of the active tools, 22 h' },
    { title: 'Load %', w: 80, kind: 'pct', dec: 0, get: (r, s) => loadOf(s, r.id), warn: (r, s) => loadOf(s, r.id) > 1, hint: 'Daily target / capacity' },
  ],
  total: s => {
    const caps = PROCESSES.map(p => ({ p, c: capOf(s, p.id) }))
    const neck = caps.reduce((m, x) => (x.c < m.c ? x : m))
    const ly = lineYield(s)
    return [
      'Line', `Bottleneck: ${neck.p.name}`, `Line yield ${(ly * 100).toFixed(2)} %`, TOOLS.length, PROCESSES.reduce((a, p) => a + activeOf(s, p.id), 0),
      '', '', '', '', '', neck.c, neck.c ? DAILY_TARGET / neck.c : 9.99,
    ]
  },
}

const EQUIPMENT: Sheet<TRow> = {
  name: 'Equipment',
  rows: TOOLS,
  note: 'One row per tool. Power OFF: the tool takes no new lots, finishes the lots it holds, then stops (grey ring in the 3D view). OEE: an own value for this tool; Delete returns it to the machine type OEE.',
  cols: [
    { title: 'Tool', w: 96, kind: 'text', get: r => r.id },
    { title: 'Step', w: 54, kind: 'text', get: r => PROC_BY_ID[r.proc].short },
    { title: 'Machine type', w: 250, kind: 'text', get: r => PROC_BY_ID[r.proc].toolName },
    {
      title: 'Power', w: 76, kind: 'bool',
      get: (r, s) => (isOff(s, r.id) ? 0 : 1), set: (r, s, v) => setTool(s, r.id, { off: !v || undefined }), def: () => 1,
      hint: 'ON / OFF. Space or Enter switches it',
    },
    {
      title: 'OEE %', w: 84, kind: 'pct', dec: 1, limits: LIMITS.oee,
      get: (r, s) => toolMachine(s, r.id, r.proc).oee, set: (r, s, v) => setTool(s, r.id, { oee: v }),
      def: r => DEFAULT_SETTINGS.machines[r.proc].oee, clear: (r, s) => setTool(s, r.id, { oee: undefined }),
      hint: 'This tool only. Delete = use the machine type OEE',
    },
    { title: 'Type OEE %', w: 96, kind: 'pct', dec: 1, get: (r, s) => s.machines[r.proc].oee, hint: 'Machines sheet value' },
    { title: 'UPH', w: 90, kind: 'int', get: (r, s) => s.machines[r.proc].uph },
    { title: 'Capacity / day', w: 124, kind: 'int', get: (r, s) => (isOff(s, r.id) ? 0 : toolCapacity(toolMachine(s, r.id, r.proc))), hint: 'Good units per day, 22 h' },
  ],
}

interface VRow {
  key: keyof TransportSetting
  vehicle: string
  what: string
  fleet: string
}
const VEHICLES: VRow[] = [
  { key: 'ohtLoaded', vehicle: 'OHT', what: 'Top speed on a job (to pick-up and with a carrier)', fleet: `${BASE_CONFIG.oht} vehicles` },
  { key: 'ohtEmpty', vehicle: 'OHT', what: 'Cruise speed while free on the loop', fleet: `${BASE_CONFIG.oht} vehicles` },
  { key: 'conv', vehicle: 'Overhead conveyor', what: 'Belt speed', fleet: MODE_LABEL.CONV },
  { key: 'convLift', vehicle: 'Overhead conveyor', what: 'Port lift up / down speed', fleet: 'per port' },
  { key: 'arv', vehicle: 'ARV (AMR)', what: 'Driving speed', fleet: `${BASE_CONFIG.arv} robots` },
]
const TRANSPORT: Sheet<VRow> = {
  name: 'Transport',
  rows: VEHICLES,
  note: 'Top speeds of the material handling vehicles. Vehicles still slow down to stop at ports and keep their spacing.',
  cols: [
    { title: 'Vehicle', w: 170, kind: 'text', get: r => r.vehicle },
    { title: 'Setting', w: 330, kind: 'text', get: r => r.what },
    {
      title: 'Speed m/s', w: 110, kind: 'num', dec: 2, limits: LIMITS.speed,
      get: (r, s) => s.transport[r.key], set: (r, s, v) => (s.transport[r.key] = v), def: r => DEFAULT_SETTINGS.transport[r.key],
    },
    { title: 'km/h', w: 84, kind: 'num', dec: 1, get: (r, s) => s.transport[r.key] * 3.6 },
    { title: 'Default m/s', w: 104, kind: 'num', dec: 2, get: r => DEFAULT_SETTINGS.transport[r.key] },
    { title: 'Fleet', w: 200, kind: 'text', get: r => r.fleet },
  ],
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SHEETS: Sheet<any>[] = [MACHINES, EQUIPMENT, TRANSPORT]

const colName = (i: number) => String.fromCharCode(65 + i)

function show(v: number | string, kind: Kind, dec = 0) {
  if (typeof v === 'string') return v
  if (kind === 'bool') return v ? 'ON' : 'OFF'
  if (kind === 'pct') return (v * 100).toFixed(dec)
  if (kind === 'int') return fmt(Math.round(v))
  return v.toFixed(dec)
}

/** Raw text for editing (no thousands separators). */
function raw(v: number | string, kind: Kind, dec = 0) {
  if (typeof v === 'string') return v
  if (kind === 'bool') return v ? 'ON' : 'OFF'
  if (kind === 'pct') return String(+(v * 100).toFixed(Math.max(dec, 2)))
  if (kind === 'int') return String(Math.round(v))
  return String(+v.toFixed(Math.max(dec, 3)))
}

/** Parse typed text: "12,000", "85", "85%" or "0.85" for percent cells. */
function parse(text: string, kind: Kind): number | null {
  const t = text.trim().replace(/,/g, '')
  if (!t) return null
  if (kind === 'bool') {
    if (/^(on|1|y|yes|true|✓)$/i.test(t)) return 1
    if (/^(off|0|n|no|false|✗|x)$/i.test(t)) return 0
    return null
  }
  const pct = t.endsWith('%')
  const n = Number(pct ? t.slice(0, -1) : t)
  if (!Number.isFinite(n)) return null
  if (kind === 'pct') return pct || n > 1 ? n / 100 : n
  return n
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9

// ------------------------------------------------------------------ page
/** Spreadsheet of simulation settings: edit, save (browser storage) and apply to the running twin. */
export function Settings() {
  const open = useUI(s => s.settings)
  const setOpen = useUI(s => s.setSettings)
  const [draft, setDraft] = useState<SimSettings>(() => cloneSettings(world.settings))
  const [applied, setApplied] = useState<SimSettings>(() => cloneSettings(world.settings))
  const [tab, setTab] = useState(0)
  const [sel, setSel] = useState<[number, number]>([0, 4])
  const [edit, setEdit] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const sheet = SHEETS[tab]
  const [r, c] = sel
  const col = sheet.cols[c]
  const row = sheet.rows[r]

  // fresh copy of the live settings each time the page opens
  useEffect(() => {
    if (!open) return
    setDraft(cloneSettings(world.settings))
    setApplied(cloneSettings(world.settings))
    setEdit(null)
    setMsg(null)
  }, [open])

  useEffect(() => {
    if (open && edit === null) gridRef.current?.focus()
  }, [open, edit, tab])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(applied), [draft, applied])
  const changedCount = useMemo(() => {
    let n = 0
    for (const sh of SHEETS) for (const rw of sh.rows) for (const cl of sh.cols) if (cl.set && !same(+cl.get(rw, draft), +cl.get(rw, applied))) n++
    return n
  }, [draft, applied])

  if (!open) return null

  const close = () => {
    if (dirty && !window.confirm('Close without saving? Your changes are lost.')) return
    setOpen(false)
  }

  /** Write a value into the draft. Returns an error text if the value is not valid. */
  const put = (ri: number, ci: number, text: string, next = draft): string | null => {
    const cl = sheet.cols[ci]
    const rw = sheet.rows[ri]
    if (!cl?.set || !rw) return null
    const v = parse(text, cl.kind)
    if (v === null) return cl.kind === 'bool' ? `"${text}": use ON or OFF` : `"${text}" is not a number`
    const [lo, hi] = cl.limits ?? [-Infinity, Infinity]
    if (v < lo || v > hi) return `${cl.title}: use ${show(lo, cl.kind, cl.dec)} to ${show(hi, cl.kind, cl.dec)}`
    cl.set(rw, next, v)
    return null
  }

  /** Confirm the cell being edited. Returns false (and keeps editing) if the value is not valid. */
  const commit = (move: [number, number]) => {
    if (edit === null) return true
    const next = cloneSettings(draft)
    const err = put(r, c, edit, next)
    if (err) {
      setMsg({ text: err, bad: true })
      return false
    }
    setDraft(next)
    setEdit(null)
    setMsg(null)
    go(move)
    return true
  }

  const go = ([dr, dc]: [number, number]) => {
    setSel(([sr, sc]) => [Math.max(0, Math.min(sheet.rows.length - 1, sr + dr)), Math.max(0, Math.min(sheet.cols.length - 1, sc + dc))])
  }

  const startEdit = (initial?: string) => {
    if (!col.set) {
      setMsg({ text: `${col.title} is calculated. Edit the white cells.` })
      return
    }
    setMsg(null)
    setEdit(initial ?? raw(col.get(row, draft), col.kind, col.dec))
  }

  /** Flip an ON/OFF cell. */
  const toggle = (ri: number, ci: number) => {
    const cl = sheet.cols[ci]
    const rw = sheet.rows[ri]
    if (!cl?.set || cl.kind !== 'bool') return
    const next = cloneSettings(draft)
    cl.set(rw, next, cl.get(rw, draft) ? 0 : 1)
    setDraft(next)
  }

  const onGridKey = (e: KeyboardEvent) => {
    if (edit !== null) return
    const k = e.key
    if (k === 'Escape') return close()
    if (k === 'ArrowUp') go([-1, 0])
    else if (k === 'ArrowDown') go([1, 0])
    else if (k === 'ArrowLeft') go([0, -1])
    else if (k === 'ArrowRight') go([0, 1])
    else if (k === 'Tab') go([0, e.shiftKey ? -1 : 1])
    else if (col.kind === 'bool' && (k === 'Enter' || k === ' ')) toggle(r, c)
    else if (k === 'Enter' || k === 'F2') startEdit()
    else if ((k === 'Delete' || k === 'Backspace') && col.set && (col.clear || col.def)) {
      // clear = remove the override, or back to the default value
      const next = cloneSettings(draft)
      if (col.clear) col.clear(row, next)
      else col.set(row, next, col.def!(row))
      setDraft(next)
    } else if (k.length === 1 && /[0-9.,%-]/.test(k) && !e.metaKey && !e.ctrlKey) startEdit(k)
    else if ((e.metaKey || e.ctrlKey) && k === 's') save()
    else return
    e.preventDefault()
  }

  const onEditKey = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Enter') commit([e.shiftKey ? -1 : 1, 0])
    else if (e.key === 'Tab') commit([0, e.shiftKey ? -1 : 1])
    else if (e.key === 'Escape') {
      setEdit(null)
      setMsg(null)
    } else return
    e.preventDefault()
  }

  /** Paste a block from Excel / Sheets (tab and newline separated), starting at the selected cell. */
  const onPaste = (e: ClipboardEvent) => {
    if (edit !== null) return
    const text = e.clipboardData.getData('text/plain')
    if (!text) return
    e.preventDefault()
    const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'))
    const next = cloneSettings(draft)
    let n = 0
    const errs: string[] = []
    lines.forEach((cells, i) =>
      cells.forEach((cell, j) => {
        const ri = r + i
        const ci = c + j
        if (!sheet.cols[ci]?.set || !sheet.rows[ri]) return
        const err = put(ri, ci, cell, next)
        if (err) errs.push(`${colName(ci)}${ri + 1}: ${err}`)
        else n++
      }),
    )
    setDraft(next)
    setMsg(errs.length ? { text: `Pasted ${n} cells. Not pasted: ${errs.slice(0, 3).join(' · ')}${errs.length > 3 ? ' …' : ''}`, bad: true } : { text: `Pasted ${n} cells.` })
  }

  const save = () => {
    const s = cloneSettings(draft)
    const ok = saveSettings(s)
    world.applySettings(s)
    setApplied(cloneSettings(s))
    setMsg({ text: ok ? 'Saved. The simulation now uses these settings.' : 'Applied to the simulation. The browser blocked storage, so the settings are lost on reload.', bad: !ok })
  }

  const discard = () => {
    setDraft(cloneSettings(applied))
    setEdit(null)
    setMsg({ text: 'Changes discarded.' })
  }

  const resetDefaults = () => {
    setDraft(cloneSettings(DEFAULT_SETTINGS))
    setEdit(null)
    setMsg({ text: 'Default values loaded. Click Save & apply to use them.' })
  }

  const ref = `${colName(c)}${r + 1}`
  const cellValue = col.get(row, draft)
  const lineOut = DAILY_TARGET * yieldFactor(draft)

  return (
    <div className="cc-root fixed inset-0 z-50 flex flex-col bg-[#05080d]" role="dialog" aria-label="Simulation settings">
      {/* title + actions */}
      <div className="flex items-center gap-4 border-b border-white/10 px-5 py-2">
        <div className="hud-title">⚙ Settings · simulation</div>
        <div className="text-[12px] text-[var(--ink3)]">
          Average UPH, OEE and yield per machine type, and transport speeds. Saved in this browser. The live twin and the what-if analysis use them.
        </div>
        <div className="ml-auto flex items-center gap-2">
          {dirty ? (
            <span className="text-[12px] text-amber-300">● {changedCount} unsaved change{changedCount === 1 ? '' : 's'}</span>
          ) : (
            <span className="text-[12px] text-emerald-300">✓ Saved</span>
          )}
          <button className="btn" onClick={resetDefaults} title="Load the plan values (not saved until you click Save & apply)">
            Reset to defaults
          </button>
          <button className="btn disabled:opacity-40" onClick={discard} disabled={!dirty}>
            Discard
          </button>
          <button className="btn !border-emerald-400/60 !bg-emerald-500/15 disabled:opacity-40" onClick={save} disabled={!dirty} title="Ctrl/⌘ + S">
            💾 Save &amp; apply
          </button>
          <button className="btn" onClick={close} title="Esc">
            ✕ Close
          </button>
        </div>
      </div>

      {/* formula bar */}
      <div className="flex items-center gap-2 border-b border-white/10 bg-[#0a1220] px-3 py-1.5 text-[13px]">
        <div className="mono w-14 rounded border border-white/10 bg-black/30 px-2 py-0.5 text-center text-[var(--ink2)]">{ref}</div>
        <div className="mono text-[var(--ink3)]">fx</div>
        <div className="mono min-w-0 flex-1 truncate rounded border border-white/10 bg-black/30 px-2 py-0.5">
          {edit ?? (typeof cellValue === 'number' ? raw(cellValue, col.kind, col.dec) + (col.kind === 'pct' ? ' %' : '') : cellValue)}
          <span className="ml-3 text-[var(--ink3)]">
            {col.hint ? `· ${col.hint}` : ''}
            {col.def ? ` · default ${show(col.def(row), col.kind, col.dec)}` : ''}
            {!col.set ? ' · calculated' : ''}
          </span>
        </div>
      </div>

      {/* grid */}
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div
          ref={gridRef}
          tabIndex={0}
          onKeyDown={onGridKey}
          onPaste={onPaste}
          className="inline-block rounded border border-white/15 outline-none"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          <table className="border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="sticky top-0 z-10 w-10 border border-white/10 bg-[#111a2a]" />
                {sheet.cols.map((cl, i) => (
                  <th key={i} className={`sticky top-0 z-10 border border-white/10 px-2 py-0.5 text-[11px] font-normal ${i === c ? 'bg-sky-900/70 text-sky-200' : 'bg-[#111a2a] text-[var(--ink3)]'}`} style={{ width: cl.w, minWidth: cl.w }}>
                    {colName(i)}
                  </th>
                ))}
              </tr>
              <tr>
                <th className="border border-white/10 bg-[#111a2a] text-[11px] font-normal text-[var(--ink3)]" />
                {sheet.cols.map((cl, i) => (
                  <th key={i} title={cl.hint} className={`border border-white/10 px-2 py-1 text-left font-semibold ${cl.set ? 'bg-[#16324d] text-sky-100' : 'bg-[#141d2c] text-[var(--ink2)]'} ${cl.kind !== 'text' ? 'text-right' : ''}`}>
                    {cl.title}
                    {cl.set && <span className="ml-1 text-[10px] text-sky-300">✎</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((rw, ri) => (
                <tr key={ri}>
                  <td className={`border border-white/10 px-1 text-center text-[11px] ${ri === r ? 'bg-sky-900/70 text-sky-200' : 'bg-[#111a2a] text-[var(--ink3)]'}`}>{ri + 1}</td>
                  {sheet.cols.map((cl, ci) => {
                    const isSel = ri === r && ci === c
                    const v = cl.get(rw, draft)
                    const changed = cl.set && typeof v === 'number' && !same(v, +cl.get(rw, applied))
                    const offDefault = cl.def && typeof v === 'number' && !same(v, cl.def(rw))
                    const warn = cl.warn?.(rw, draft)
                    const rowOff = sheet === EQUIPMENT && isOff(draft, (rw as TRow).id)
                    return (
                      <td
                        key={ci}
                        onMouseDown={e => {
                          if (isSel) return
                          // confirm the open edit first; a bad value keeps the cell open
                          if (edit !== null && !commit([0, 0])) return e.preventDefault()
                          setSel([ri, ci])
                        }}
                        onDoubleClick={() => {
                          setSel([ri, ci])
                          if (cl.kind === 'bool') toggle(ri, ci)
                          else if (cl.set) setEdit(raw(v, cl.kind, cl.dec))
                        }}
                        title={offDefault && cl.def ? `Default: ${show(cl.def(rw), cl.kind, cl.dec)}` : undefined}
                        className={[
                          'relative h-[30px] cursor-cell border border-white/10 px-2',
                          cl.kind !== 'text' ? 'text-right' : '',
                          cl.set ? 'bg-[#0f1b2c] text-white' : 'bg-[#0a111c] text-[var(--ink2)]',
                          changed ? '!bg-amber-500/15' : '',
                          warn ? '!text-rose-300' : '',
                          cl.kind === 'bool' ? (v ? '!text-center font-semibold !text-emerald-300' : '!text-center font-semibold !text-slate-400') : '',
                          rowOff && cl.kind !== 'bool' ? 'opacity-45' : '',
                          isSel ? 'outline outline-2 -outline-offset-1 outline-sky-400' : '',
                        ].join(' ')}
                      >
                        {isSel && edit !== null ? (
                          <input
                            autoFocus
                            value={edit}
                            onChange={e => setEdit(e.target.value)}
                            onKeyDown={onEditKey}
                            onBlur={() => edit !== null && commit([0, 0])}
                            className="mono absolute inset-0 w-full bg-[#0b2238] px-2 text-right text-white outline-none"
                          />
                        ) : (
                          <>
                            {show(v, cl.kind, cl.dec)}
                            {offDefault && <span className="absolute right-0 top-0 h-0 w-0 border-l-[7px] border-t-[7px] border-l-transparent border-t-amber-400" />}
                          </>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {sheet.total && (
                <tr>
                  <td className="border border-white/10 bg-[#111a2a]" />
                  {sheet.total(draft).map((v, i) => {
                    const cl = sheet.cols[i]
                    return (
                      <td key={i} className={`h-[30px] border border-white/10 bg-[#141d2c] px-2 font-semibold text-sky-100 ${cl.kind !== 'text' ? 'text-right' : ''}`}>
                        {v === '' ? '' : show(v, cl.kind, cl.dec)}
                      </td>
                    )
                  })}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-[1100px] text-[12px] leading-relaxed text-[var(--ink3)]">
          {sheet.note} Click a cell and type, or double-click. Enter / Tab to confirm, Esc to cancel, Delete to set the default. Paste a block from Excel to fill many cells.
          {tab === 0 && <> Expected good output at plan release: <span className="text-[var(--ink2)]">{fmt(Math.round(lineOut))} units/day</span> (line yield against the plan).</>}
        </p>
        <div className="mt-2 flex flex-wrap gap-4 text-[11.5px] text-[var(--ink3)]">
          <span><span className="mr-1 inline-block h-3 w-3 border border-white/20 bg-[#0f1b2c] align-middle" />editable</span>
          <span><span className="mr-1 inline-block h-3 w-3 border border-white/20 bg-[#0a111c] align-middle" />calculated</span>
          <span><span className="mr-1 inline-block h-3 w-3 border border-white/20 bg-amber-500/30 align-middle" />not saved yet</span>
          <span><span className="mr-1 inline-block h-0 w-0 border-l-[7px] border-t-[7px] border-l-transparent border-t-amber-400 align-middle" /> not the default value</span>
          <span className="text-rose-300">red = over capacity</span>
          <span className="text-slate-400">OFF = tool switched off</span>
        </div>
      </div>

      {/* status line */}
      {msg && <div className={`border-t border-white/10 px-4 py-1.5 text-[12.5px] ${msg.bad ? 'bg-rose-950/60 text-rose-200' : 'bg-[#0a1220] text-emerald-200'}`}>{msg.text}</div>}

      {/* sheet tabs */}
      <div className="flex items-end gap-0.5 border-t border-white/10 bg-[#0a1220] px-3">
        {SHEETS.map((sh, i) => (
          <button
            key={sh.name}
            onClick={() => {
              setTab(i)
              setSel([0, SHEETS[i].cols.findIndex(x => x.set)])
              setMsg(null)
            }}
            className={`rounded-b px-4 py-1.5 text-[13px] ${i === tab ? 'border-x border-b border-sky-400/50 bg-[#05080d] font-semibold text-sky-200' : 'text-[var(--ink3)] hover:text-[var(--ink)]'}`}
          >
            {sh.name}
          </button>
        ))}
      </div>
    </div>
  )
}
