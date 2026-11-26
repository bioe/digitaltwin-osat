import { create } from 'zustand'
import { snapshot, type Snapshot } from './data/meters'
import { CATEGORY, type Lot } from './data/shops'

export type Metric = 'power' | 'water' | 'category'
export type FloorView = 'ALL' | 'G' | 'M'

interface State {
  metric: Metric
  view: FloorView
  sel: string | null
  snap: Snapshot
  set: (p: Partial<Pick<State, 'metric' | 'view' | 'sel'>>) => void
  tick: () => void
}

export const useStore = create<State>((set) => ({
  metric: 'power',
  view: 'ALL',
  sel: null,
  snap: snapshot(new Date()),
  set,
  tick: () => set({ snap: snapshot(new Date()) }),
}))

// low -> mid -> high colour ramps
export const RAMP = {
  power: ['#1c3350', '#ffb020', '#ff3045'],
  water: ['#1c3350', '#2b8fd6', '#9ff3ff'],
} as const

function mix(a: string, b: string, t: number) {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')
}

/** 0..1 share of the busiest lot, sqrt-scaled so small tenants are still readable. */
export function intensity(s: State, lot: Lot) {
  const l = s.snap.live[lot.id]
  return s.metric === 'water' ? Math.sqrt(l.lph / (s.snap.maxLph || 1)) : Math.sqrt(l.kw / (s.snap.maxKw || 1))
}

export function lotColor(s: State, lot: Lot) {
  if (s.metric === 'category') return CATEGORY[lot.cat].color
  const [lo, mid, hi] = RAMP[s.metric]
  const t = intensity(s, lot)
  return t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, t * 2 - 1)
}
