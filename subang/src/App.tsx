import { useEffect } from 'react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ALERT, rows } from './data/meters'
import { CATEGORY, LOTS, areaM2, type Lot } from './data/shops'
import { Scene } from './scene/Scene'
import { RAMP, useStore, type FloorView, type Metric } from './store'

const n = (v: number, d = 1) => v.toLocaleString('en-MY', { minimumFractionDigits: d, maximumFractionDigits: d })
const logoUrl = (name: string) => `${import.meta.env.BASE_URL}logos/${name}.png`

function Kpi({ label, value, unit, color }: { label: string; value: string; unit: string; color?: string }) {
  return (
    <div className="px-4 border-l border-[var(--line)]">
      <div className="text-[10px] uppercase tracking-widest text-[var(--ink3)]">{label}</div>
      <div className="num text-2xl leading-6" style={{ color }}>
        {value} <span className="text-xs text-[var(--ink2)]">{unit}</span>
      </div>
    </div>
  )
}

function Toggle<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1">
      {options.map(([v, label]) => (
        <button key={v} className="btn" aria-pressed={value === v} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  )
}

function TopBar() {
  const { snap, metric, view, set } = useStore()
  const alerts = Object.values(snap.live).filter((l) => l.alert).length
  return (
    <header className="panel absolute top-3 left-3 right-3 flex items-center gap-4 px-4 py-2 z-10">
      <img src={`${import.meta.env.BASE_URL}bioenergy.png`} alt="Bioenergy Projects" className="h-11" />
      <div>
        <div className="hud-title text-base! leading-4! text-white!">Digital Twin AI Smart Metering</div>
        <div className="hud-title text-[11px]! leading-4!">by Bioenergy Projects</div>
        <div className="mono text-[10px] text-[var(--ink3)]">
          {snap.at.toLocaleString('en-MY')} · <span className="text-[var(--power)]">MOCK DATA</span>
        </div>
      </div>
      <Kpi label="Load now" value={n(snap.totalKw)} unit="kW" color="var(--power)" />
      <Kpi label="Energy today" value={n(snap.totalKwh, 0)} unit="kWh" color="var(--power)" />
      <Kpi label="Flow now" value={n(snap.totalLph, 0)} unit="L/h" color="var(--water)" />
      <Kpi label="Water today" value={n(snap.totalM3)} unit="m³" color="var(--water)" />
      <Kpi label="Alerts" value={String(alerts)} unit="" color={alerts ? '#ff3045' : undefined} />
      <div className="ml-auto flex gap-4">
        <Toggle<Metric> value={metric} onChange={(metric) => set({ metric })}
          options={[['power', 'POWER'], ['water', 'WATER'], ['category', 'TENANT MIX']]} />
        <Toggle<FloorView> value={view} onChange={(view) => set({ view })}
          options={[['ALL', 'ALL'], ['G', 'G FLOOR'], ['M', 'M FLOOR']]} />
        <button className="btn" title="Toggle fullscreen (Esc to exit)" aria-label="Toggle fullscreen"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>
          ⛶
        </button>
      </div>
    </header>
  )
}

function Ranking() {
  const { snap, metric, view, sel, set } = useStore()
  const water = metric === 'water'
  const val = (l: Lot) => (water ? snap.live[l.id].lph : snap.live[l.id].kw)
  const top = LOTS.filter((l) => view === 'ALL' || l.floor === view).sort((a, b) => val(b) - val(a)).slice(0, 12)
  const max = val(top[0]) || 1
  return (
    <aside className="panel absolute left-3 top-24 w-64 p-3 z-10">
      <div className="hud-title mb-2">Top {water ? 'water' : 'power'} users</div>
      {top.map((l) => (
        <button key={l.id} onClick={() => set({ sel: l.id })}
          className={`block w-full text-left px-1 py-1 rounded cursor-pointer hover:bg-white/5 ${sel === l.id ? 'bg-white/10' : ''}`}>
          <div className="flex justify-between text-xs gap-2">
            <span className="truncate">
              <span className="mono text-[var(--ink3)]">{l.id}</span> {l.brand}
              {snap.live[l.id].alert && <span style={{ color: ALERT[snap.live[l.id].alert!].color }}> ●</span>}
            </span>
            <span className="num shrink-0">{water ? `${n(val(l), 0)} L/h` : `${n(val(l))} kW`}</span>
          </div>
          <div className="h-1 mt-0.5 rounded bg-white/5">
            <div className="h-1 rounded" style={{ width: `${(val(l) / max) * 100}%`, background: water ? 'var(--water)' : 'var(--power)' }} />
          </div>
        </button>
      ))}
      <div className="hud-title mt-3 mb-1">Alerts</div>
      {LOTS.filter((l) => snap.live[l.id].alert).map((l) => {
        const a = ALERT[snap.live[l.id].alert!]
        return (
          <button key={l.id} onClick={() => set({ sel: l.id })}
            className="block w-full text-left px-1 py-1 rounded cursor-pointer hover:bg-white/5 text-xs">
            <span style={{ color: a.color }}>● {a.title}</span>
            <span className="text-[var(--ink2)]"> · <span className="mono text-[var(--ink3)]">{l.id}</span> {l.brand}</span>
          </button>
        )
      })}
    </aside>
  )
}

function Chart({ lot, kind }: { lot: Lot; kind: 'power' | 'water' }) {
  const at = useStore((s) => s.snap.at)
  const data = rows(lot, kind, at).map((r) => ({ h: new Date(r.date_read).getHours(), v: +r.value.toFixed(2) }))
  const color = kind === 'power' ? '#ffb020' : '#38bdf8'
  return (
    <div className="h-24">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
          <XAxis dataKey="h" type="number" domain={[0, 23]} tickCount={7} tick={{ fill: '#6b819e', fontSize: 10 }} />
          <YAxis tick={{ fill: '#6b819e', fontSize: 10 }} />
          <Tooltip contentStyle={{ background: '#0a1322', border: '1px solid #1e3a5f', fontSize: 11 }}
            labelFormatter={(h) => `${h}:00`} formatter={(v) => [`${v} ${kind === 'power' ? 'kWh' : 'L'}`, '']} />
          <Area dataKey="v" stroke={color} fill={color} fillOpacity={0.25} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function Detail() {
  const { sel, snap, set } = useStore()
  const lot = LOTS.find((l) => l.id === sel)
  if (!lot) return null
  const live = snap.live[lot.id]
  const meter = rows(lot, 'power', snap.at).at(-1)!
  return (
    <aside className="panel absolute right-3 top-24 w-80 p-4 z-10">
      <button className="absolute right-3 top-2 text-[var(--ink3)] cursor-pointer" aria-label="Close" onClick={() => set({ sel: null })}>✕</button>
      <div className="flex items-center gap-3">
        {lot.logo && <img src={logoUrl(lot.logo)} alt="" className="w-14 h-14 rounded-full" />}
        <div>
          <div className="text-lg font-semibold leading-5">{lot.brand}</div>
          <div className="mono text-xs text-[var(--ink2)]">Lot {lot.id} · {lot.floor} Floor · {n(areaM2(lot), 0)} m²</div>
          <div className="text-xs" style={{ color: CATEGORY[lot.cat].color }}>{CATEGORY[lot.cat].label}</div>
        </div>
      </div>
      {live.alert && (
        <div className="mt-3 text-xs px-2 py-1 rounded border" style={{ borderColor: ALERT[live.alert].color, color: ALERT[live.alert].color }}>
          <b>{ALERT[live.alert].title}</b> — {ALERT[live.alert].detail}
        </div>
      )}
      <div className="hud-title mt-4" style={{ color: 'var(--power)' }}>Power meter <span className="mono text-[10px] text-[var(--ink3)]">{meter.meter_sn}</span></div>
      <div className="flex gap-6 my-1">
        <div><span className="num text-2xl">{n(live.kw, 2)}</span> <span className="text-xs text-[var(--ink2)]">kW now</span></div>
        <div><span className="num text-2xl">{n(live.kwhToday)}</span> <span className="text-xs text-[var(--ink2)]">kWh today</span></div>
      </div>
      <div className="mono text-[10px] text-[var(--ink3)]">
        cumulative_kwh {n(meter.cumulative_kwh)} · balance_kwh{' '}
        <span style={{ color: live.alert === 'topup' ? ALERT.topup.color : undefined }}>{n(live.balanceKwh)}</span>
      </div>
      <Chart lot={lot} kind="power" />
      <div className="hud-title mt-3">Water meter</div>
      <div className="flex gap-6 my-1">
        <div><span className="num text-2xl">{n(live.lph, 0)}</span> <span className="text-xs text-[var(--ink2)]">L/h now</span></div>
        <div><span className="num text-2xl">{n(live.m3Today, 2)}</span> <span className="text-xs text-[var(--ink2)]">m³ today</span></div>
      </div>
      <Chart lot={lot} kind="water" />
    </aside>
  )
}

function Legend() {
  const metric = useStore((s) => s.metric)
  return (
    <div className="panel absolute left-3 bottom-3 p-3 z-10 text-xs">
      {metric === 'category' ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {Object.values(CATEGORY).map((c) => (
            <div key={c.label} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm" style={{ background: c.color }} />{c.label}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="hud-title mb-1">{metric === 'power' ? 'Power draw (kW)' : 'Water flow (L/h)'}</div>
          <div className="w-56 h-2 rounded" style={{ background: `linear-gradient(90deg, ${RAMP[metric].join(',')})` }} />
          <div className="flex justify-between text-[var(--ink3)] mt-0.5"><span>low</span><span>high</span></div>
        </>
      )}
    </div>
  )
}

export function App() {
  const tick = useStore((s) => s.tick)
  useEffect(() => {
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [tick])
  return (
    <div className="relative w-full h-full">
      <Scene />
      <TopBar />
      <Ranking />
      <Detail />
      <Legend />
    </div>
  )
}
