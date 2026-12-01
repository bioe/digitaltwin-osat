import { create } from 'zustand'
import { snapshot, type Snapshot } from './data/meters'
import { CATEGORY, type Lot } from './data/shops'

export type Metric = 'power' | 'water' | 'category'
export type FloorView = 'ALL' | 'G' | 'M'
export type Theme = 'dark' | 'light'

/** Scene colours and heat ramps (low -> mid -> high) per theme. UI colours live in index.css. */
export const THEME = {
  dark: {
    bg: '#0b1220', ground: '#0d1728', grid: ['#16324d', '#122238'], slab: '#17263d', edge: '#38bdf8',
    zoneInk: '#7fa3c7', shopEdge: '#0b1220', selEdge: '#ffffff', stem: '#e6eefb',
    power: ['#1c3350', '#ffb020', '#ff3045'], water: ['#1c3350', '#2b8fd6', '#9ff3ff'],
  },
  light: {
    bg: '#e8eef5', ground: '#dde6ef', grid: ['#b9c8d8', '#cfdae6'], slab: '#f8fafc', edge: '#0284c7',
    zoneInk: '#4b6a8a', shopEdge: '#475569', selEdge: '#0f1b2e', stem: '#475569',
    power: ['#cbd7e4', '#ffb020', '#ff3045'], water: ['#cbd7e4', '#38bdf8', '#0b4f9e'],
  },
} as const

function savedTheme(): Theme {
  try {
    return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light' // storage blocked: page still works
  }
}

interface State {
  metric: Metric
  view: FloorView
  sel: string | null
  theme: Theme
  snap: Snapshot
  set: (p: Partial<Pick<State, 'metric' | 'view' | 'sel' | 'theme'>>) => void
  tick: () => void
}

export const useStore = create<State>((set) => ({
  metric: 'power',
  view: 'ALL',
  sel: null,
  theme: savedTheme(),
  snap: snapshot(new Date()),
  set,
  tick: () => set({ snap: snapshot(new Date()) }),
}))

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
  const [lo, mid, hi] = THEME[s.theme][s.metric]
  const t = intensity(s, lot)
  return t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, t * 2 - 1)
}
