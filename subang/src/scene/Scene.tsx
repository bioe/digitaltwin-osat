import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Billboard, Edges, OrbitControls, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { FLOOR_Y, LOTS, SLABS, ZONES, box, type Floor, type Lot } from '../data/shops'
import { ALERT } from '../data/meters'
import { THEME, lotColor, useStore } from '../store'

const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0]

/** Text drawn to a canvas: no font fetches, and one draw call per label. */
function textTexture(w: number, d: number, lines: [string, string?], ink = '#ffffff') {
  const PX = 48
  const c = document.createElement('canvas')
  c.width = Math.max(32, Math.round(w * PX))
  c.height = Math.max(32, Math.round(d * PX))
  const ctx = c.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const put = (s: string, y: number, maxH: number, weight: number) => {
    const size = Math.min(maxH, (c.width * 0.92) / (s.length * 0.58))
    ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`
    if (ink === '#ffffff') {
      // dark outline keeps white roof text readable on any heat colour
      ctx.lineWidth = size * 0.18
      ctx.strokeStyle = 'rgba(8,14,26,0.85)'
      ctx.strokeText(s, c.width / 2, y)
    }
    ctx.fillStyle = ink
    ctx.fillText(s, c.width / 2, y)
  }
  const [a, b] = lines
  if (b) {
    put(a, c.height * 0.32, c.height * 0.3, 700)
    put(b, c.height * 0.7, c.height * 0.2, 600)
  } else put(a, c.height / 2, c.height * 0.5, 700)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Label lying flat, turned 90° when the footprint is deeper than it is wide. */
function FlatLabel({ w, d, y, lines, ink }: { w: number; d: number; y: number; lines: [string, string?]; ink?: string }) {
  const turn = d > w * 1.3
  const [lw, ld] = turn ? [d, w] : [w, d]
  const tex = useMemo(() => textTexture(lw, ld, lines, ink), [lw, ld, lines[0], lines[1], ink])
  return (
    <mesh position={[0, y, 0]} rotation={[FLAT[0], 0, turn ? Math.PI / 2 : 0]} raycast={() => null}>
      <planeGeometry args={[lw, ld]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

function Logo({ name, y, r }: { name: string; y: number; r: number }) {
  const tex = useTexture(`${import.meta.env.BASE_URL}logos/${name}.png`)
  return (
    <Billboard position={[0, y, 0]}>
      <mesh raycast={() => null}>
        <circleGeometry args={[r, 40]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </Billboard>
  )
}

function AlertRing({ r, color }: { r: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * 0.8) % 1
    ref.current!.scale.setScalar(1 + t * 0.6)
    ;(ref.current!.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t)
  })
  return (
    <mesh ref={ref} rotation={FLAT} position={[0, 0.08, 0]} raycast={() => null}>
      <ringGeometry args={[r, r + 0.5, 48]} />
      <meshBasicMaterial color={color} transparent toneMapped={false} />
    </mesh>
  )
}

function Shop({ lot }: { lot: Lot }) {
  const color = useStore((s) => lotColor(s, lot))
  const sel = useStore((s) => s.sel === lot.id)
  const alert = useStore((s) => s.snap.live[lot.id].alert)
  const set = useStore((s) => s.set)
  const th = THEME[useStore((s) => s.theme)]
  const b = box(lot.r, lot.floor)
  const b2 = lot.r2 && box(lot.r2, lot.floor)
  const small = Math.min(b.w, b.d) < 3.2
  const h = lot.seating ? 0.5 : small ? 2.2 : 3.4
  const logoR = Math.min(1.9, Math.max(1.15, Math.min(b.w, b.d) * 0.42))
  const mat = <meshStandardMaterial color={color} roughness={0.55} emissive={color} emissiveIntensity={sel ? 0.55 : 0.22} />
  const edges = <Edges color={sel ? th.selEdge : th.shopEdge} lineWidth={sel ? 3 : 1} />
  return (
    <group
      position={[b.x, FLOOR_Y[lot.floor], b.z]}
      onClick={(e) => (e.stopPropagation(), set({ sel: lot.id }))}
      onPointerOver={(e) => (e.stopPropagation(), (document.body.style.cursor = 'pointer'))}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[b.w - 0.12, h, b.d - 0.12]} />
        {mat}
        {edges}
      </mesh>
      {b2 && (
        <mesh position={[b2.x - b.x, h / 2, b2.z - b.z]} castShadow>
          <boxGeometry args={[b2.w - 0.12, h, b2.d - 0.12]} />
          {mat}
          {edges}
        </mesh>
      )}
      <FlatLabel w={b.w - 0.3} d={b.d - 0.3} y={h + 0.03} lines={small ? [lot.id] : [lot.id, lot.brand]} />
      {lot.logo && (
        <>
          <mesh position={[0, h + 1.1, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.05, 0.05, 2.2]} />
            <meshBasicMaterial color={th.stem} />
          </mesh>
          <Suspense fallback={null}>
            <Logo name={lot.logo} y={h + 2.2 + logoR} r={logoR} />
          </Suspense>
        </>
      )}
      {alert && <AlertRing r={Math.max(b.w, b.d) * 0.6} color={ALERT[alert].color} />}
    </group>
  )
}

function FloorLevel({ floor }: { floor: Floor }) {
  const view = useStore((s) => s.view)
  const th = THEME[useStore((s) => s.theme)]
  if (view !== 'ALL' && view !== floor) return null
  const ghost = floor === 'M' && view === 'ALL' // see G through the mezzanine slab
  return (
    <group>
      {SLABS[floor].map((r, i) => {
        const b = box(r, floor)
        return (
          <mesh key={i} position={[b.x, FLOOR_Y[floor] - 0.26, b.z]} receiveShadow={!ghost}>
            <boxGeometry args={[b.w, 0.5, b.d]} />
            <meshStandardMaterial color={th.slab} roughness={0.9} transparent={ghost} opacity={ghost ? 0.16 : 1} depthWrite={!ghost} />
            <Edges color={th.edge} />
          </mesh>
        )
      })}
      {ZONES.filter((z) => z.floor === floor).map((z) => {
        const b = box(z.r, floor)
        return (
          <group key={z.label} position={[b.x, FLOOR_Y[floor], b.z]}>
            <mesh rotation={FLAT} position={[0, 0.02, 0]} raycast={() => null}>
              <planeGeometry args={[b.w, b.d]} />
              <meshBasicMaterial color={th.edge} transparent opacity={0.07} depthWrite={false} />
            </mesh>
            <FlatLabel w={b.w} d={b.d} y={0.04} lines={[z.label]} ink={th.zoneInk} />
          </group>
        )
      })}
      {LOTS.filter((l) => l.floor === floor).map((l) => <Shop key={l.id} lot={l} />)}
    </group>
  )
}

export function Scene() {
  const set = useStore((s) => s.set)
  const theme = useStore((s) => s.theme)
  const th = THEME[theme]
  return (
    <Canvas shadows camera={{ position: [0, 118, 92], fov: 40, near: 1, far: 600 }} onPointerMissed={() => set({ sel: null })}>
      <color attach="background" args={[th.bg]} />
      <fog attach="fog" args={[th.bg, 160, 380]} />
      <ambientLight intensity={1.1} />
      <directionalLight
        position={[40, 90, 50]} intensity={1.6} castShadow
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-90} shadow-camera-right={90}
        shadow-camera-top={90} shadow-camera-bottom={-90} shadow-camera-far={260}
      />
      <mesh rotation={FLAT} position={[0, -0.55, -20]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color={th.ground} roughness={1} />
      </mesh>
      <gridHelper key={theme} args={[600, 120, th.grid[0], th.grid[1]]} position={[0, -0.53, -20]} />
      <Suspense fallback={null}>
        <FloorLevel floor="G" />
        <FloorLevel floor="M" />
      </Suspense>
      <OrbitControls makeDefault target={[0, 0, -20]} enableDamping maxPolarAngle={1.45} minDistance={18} maxDistance={260} />
    </Canvas>
  )
}
