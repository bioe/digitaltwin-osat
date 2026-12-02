// MOCK meter feed. Deterministic per lot, shaped like the Smartmeter DB so the
// real source can replace `hourly()` / `snapshot()` without touching the scene or UI.
import { LOTS, areaM2, type Category, type Lot } from './shops'

/** Mirrors a `meter_data` row. Water reuses the shape with `value` in litres (DB has no water columns yet). */
export interface MeterRow {
  meter_sn: string
  lot_number: string
  date_read: string // ISO hour
  value: number // consumption in the interval: kWh (power) or litres (water)
  cumulative_kwh: number // running register; cumulative litres for water
}

export type AlertKind = 'power' | 'water' | 'topup' | 'cutoff' | 'temp'
/** Normal terminal temperature band in °C. Any phase outside it raises the `temp` alert. */
export const TEMP_OK = [30, 35] as const
export const tempOk = (t: number) => t >= TEMP_OK[0] && t <= TEMP_OK[1]
export const ALERT: Record<AlertKind, { title: string; detail: string; color: string }> = {
  power: { title: 'High Load', detail: 'Load well above trade baseline', color: '#ff3045' },
  water: { title: 'Possible Leak', detail: 'Continuous overnight flow', color: '#ff3045' },
  topup: { title: 'Top Up Required', detail: 'Prepaid balance almost used up', color: '#ffb020' },
  temp: { title: 'Temperature Alarm', detail: `Phase temperature outside ${TEMP_OK[0]}-${TEMP_OK[1]} °C`, color: '#ff3045' },
  cutoff: { title: 'Power Disconnected', detail: 'Supply cut off: prepaid balance used up, payment not made', color: '#a855f7' },
}

export interface Live {
  kw: number
  kwhToday: number
  lph: number // litres per hour right now
  m3Today: number
  balanceKwh: number // prepaid credit left, `balance_kwh` in the DB
  tempC: [number, number, number] // terminal temperature per phase L1, L2, L3
  alert: AlertKind | null
}
export interface Snapshot {
  at: Date
  live: Record<string, Live>
  maxKw: number
  maxLph: number
  totalKw: number
  totalKwh: number
  totalLph: number
  totalM3: number
}

// connected load W/m² and water litres/m²/day by trade
const W_M2: Record<Category, number> = {
  fnb: 130, dutyfree: 55, shopping: 45, convenience: 85, wellness: 50,
  ticketing: 30, it: 60, money: 35, office: 28, lounge: 38, vacant: 2,
}
const L_M2_DAY: Record<Category, number> = {
  fnb: 28, dutyfree: 1, shopping: 1, convenience: 3, wellness: 5,
  ticketing: 0.8, it: 0.8, money: 0.8, office: 2, lounge: 4, vacant: 0,
}
// mock anomalies so the alert visuals have something to show
const HOT_L2 = 'G24' // mock overheating terminal on one phase
const ANOMALY: Record<string, AlertKind> = { G32B: 'power', G17: 'water', G14: 'topup', G10B: 'cutoff' }

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10000) / 10000
}

const bell = (h: number, mu: number) => Math.exp(-((h - mu) ** 2) / 6.5)
/** 0..1 activity at hour h. Offices keep office hours; the rest follow terminal hours 05:00-23:00. */
function activity(h: number, cat: Category) {
  if (cat === 'office' || cat === 'lounge') return h >= 8 && h < 18 ? 1 : 0.18
  if (h < 5 || h >= 23) return 0.2 // fridges and standby only
  return 0.45 + 0.55 * Math.max(bell(h, 7.5), bell(h, 13), bell(h, 19))
}

const cache = new Map<string, { kwh: number[]; litres: number[] }>()
/** 24 hourly values for a typical day. */
export function hourly(lot: Lot) {
  let v = cache.get(lot.id)
  if (v) return v
  const a = areaM2(lot)
  const k = 0.8 + 0.4 * hash(lot.id)
  const peakKw = lot.seating ? a * 0.008 : Math.max(lot.cat === 'vacant' ? 0.02 : 0.35, (a * W_M2[lot.cat] * k) / 1000)
  const dayL = lot.seating ? 0 : a * L_M2_DAY[lot.cat] * k
  const act = Array.from({ length: 24 }, (_, h) => activity(h, lot.cat))
  const wAct = act.map((x) => Math.max(0, x - 0.19)) // no taps running overnight
  const wSum = wAct.reduce((s, x) => s + x, 0)
  const an = ANOMALY[lot.id]
  v = {
    kwh: act.map((x, h) => peakKw * x * (0.94 + 0.12 * hash(lot.id + h)) * (an === 'power' ? 1.7 : an === 'cutoff' ? 0 : 1)),
    litres: wAct.map((x) => (dayL * x) / wSum + (an === 'water' ? 90 : 0)), // leak: constant flow all night
  }
  cache.set(lot.id, v)
  return v
}

const snOf = (lot: Lot, kind: 'power' | 'water') =>
  (kind === 'power' ? 'EM' : 'WM') + String(Math.floor(hash(lot.id + kind) * 9e7 + 1e7))

/** Today's hourly rows up to `now`, DB-shaped. */
export function rows(lot: Lot, kind: 'power' | 'water', now: Date): MeterRow[] {
  const h = hourly(lot)[kind === 'power' ? 'kwh' : 'litres']
  let cum = Math.round(hash(lot.id) * 40000 + 5000)
  return h.slice(0, now.getHours() + 1).map((value, i) => {
    cum += value
    const d = new Date(now)
    d.setHours(i, 0, 0, 0)
    return { meter_sn: snOf(lot, kind), lot_number: lot.id, date_read: d.toISOString(), value, cumulative_kwh: cum }
  })
}

export function snapshot(at: Date): Snapshot {
  const hf = at.getHours() + at.getMinutes() / 60 + at.getSeconds() / 3600
  const h0 = Math.floor(hf), f = hf - h0, h1 = (h0 + 1) % 24
  const s: Snapshot = { at, live: {}, maxKw: 0, maxLph: 0, totalKw: 0, totalKwh: 0, totalLph: 0, totalM3: 0 }
  for (const lot of LOTS) {
    const { kwh, litres } = hourly(lot)
    const wob = 1 + 0.05 * Math.sin(at.getTime() / 7000 + hash(lot.id) * 6.28)
    const now = (a: number[]) => (a[h0] * (1 - f) + a[h1] * f) * wob
    const sofar = (a: number[]) => a.slice(0, h0).reduce((x, y) => x + y, 0) + a[h0] * f
    // mock: stays inside TEMP_OK at any load (30.5 to ~34.5), small fixed spread between phases
    const rise = 3 * (now(kwh) / (Math.max(...kwh) || 1))
    const tempC = [0, 1, 2].map((p) => 30.5 + rise + hash(lot.id + 'L' + p) * 0.8 + (lot.id === HOT_L2 && p === 1 ? 9 : 0)) as Live['tempC']
    const l: Live = {
      tempC,
      kw: now(kwh), kwhToday: sofar(kwh), lph: now(litres), m3Today: sofar(litres) / 1000,
      balanceKwh: ANOMALY[lot.id] === 'cutoff' ? 0 : ANOMALY[lot.id] === 'topup' ? 3.5 : 120 + hash(lot.id + 'bal') * 800,
      alert: ANOMALY[lot.id] ?? (tempC.every(tempOk) ? null : 'temp'),
    }
    s.live[lot.id] = l
    s.maxKw = Math.max(s.maxKw, l.kw)
    s.maxLph = Math.max(s.maxLph, l.lph)
    s.totalKw += l.kw
    s.totalKwh += l.kwhToday
    s.totalLph += l.lph
    s.totalM3 += l.m3Today
  }
  return s
}
