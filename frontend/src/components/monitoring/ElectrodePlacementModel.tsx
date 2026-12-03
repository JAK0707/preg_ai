import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import gsap from 'gsap'
import { ELECTRODE_POINTS } from './electrodePoints'
import { CHANNEL_COLORS, CHANNEL_IDS, type ChannelId } from '@/services/mock/mockChannels'

// ---------------------------------------------------------------------------
// Stylised medical visualisation of a third-trimester abdomen: translucent
// torso shell, uterus, fetus in cephalic position, placenta/cord and the
// 3 + 1 EHG electrode layout.
//
// It is built procedurally (no external asset) as a schematic, not a scan-
// accurate model. All anatomy lives in this file; electrode coordinates come
// from electrodePoints.ts.
// ---------------------------------------------------------------------------

export type ViewPreset = 'front' | 'side' | 'angle'
export interface ChannelStatusInfo {
  status: 'good' | 'fair' | 'poor'
  snrDb: number
  contact: number
}

const VIEWS: Record<ViewPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [0, 0.0, 2.75], target: [0, -0.06, 0.1] },
  side: { pos: [2.75, 0.0, 0.2], target: [0, -0.06, 0.1] },
  angle: { pos: [1.55, 0.3, 2.3], target: [0, -0.06, 0.1] },
}

const STATUS_COLOR = { good: 0x34d399, fair: 0xfbbf24, poor: 0xf87171 } as const

// --- torso profile helpers -------------------------------------------------
function profile(points: [number, number][], y: number): number {
  if (y <= points[0][0]) return points[0][1]
  for (let i = 0; i < points.length - 1; i++) {
    const [y0, v0] = points[i]
    const [y1, v1] = points[i + 1]
    if (y <= y1) {
      const t = (y - y0) / (y1 - y0)
      const s = (1 - Math.cos(Math.PI * t)) / 2
      return v0 + (v1 - v0) * s
    }
  }
  return points[points.length - 1][1]
}
const Y_MIN = -0.72
const Y_MAX = 0.64
const HALF_WIDTH: [number, number][] = [[-0.72, 0.35], [-0.45, 0.4], [-0.15, 0.37], [0.15, 0.31], [0.4, 0.32], [0.64, 0.34]]
const DEPTH_FRONT: [number, number][] = [[-0.72, 0.2], [-0.45, 0.3], [-0.22, 0.47], [-0.05, 0.54], [0.12, 0.48], [0.3, 0.32], [0.5, 0.3], [0.64, 0.27]]
const DEPTH_BACK: [number, number][] = [[-0.72, 0.2], [-0.45, 0.24], [-0.1, 0.18], [0.3, 0.16], [0.64, 0.16]]

function buildTorso(rings = 96, seg = 72) {
  const yMin = Y_MIN
  const yMax = Y_MAX
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rings; i++) {
    const y = yMin + ((yMax - yMin) * i) / rings
    const a = profile(HALF_WIDTH, y)
    const bf = profile(DEPTH_FRONT, y)
    const bb = profile(DEPTH_BACK, y)
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2
      const s = Math.sin(th)
      const depth = bb + (bf - bb) * (0.5 + 0.5 * s)
      pos.push(a * Math.cos(th), y, s * depth)
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j
      const b = a + seg + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return { geometry: g, rings, seg, positions: pos }
}

const UTERUS_CENTER = new THREE.Vector3(0, -0.05, 0.17)
const UTERUS_RADII = new THREE.Vector3(0.24, 0.37, 0.28)

function buildUterusGeometry(scale = 1) {
  const g = new THREE.SphereGeometry(1, 48, 36)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const taper = 0.8 + 0.2 * smooth((y + 1) / 2) // narrower toward the cervix
    p.setXYZ(i, x * UTERUS_RADII.x * taper * scale, y * UTERUS_RADII.y * scale, z * UTERUS_RADII.z * taper * scale)
  }
  g.computeVertexNormals()
  return g
}
const smooth = (t: number) => t * t * (3 - 2 * t)

function tube(points: THREE.Vector3[], radius: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points)
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 10, false), mat)
}

interface Limb {
  pivot: THREE.Group
  base: number
  phase: number
  amp: number
}

function buildFetus(mat: THREE.Material) {
  const group = new THREE.Group()
  const limbs: Limb[] = []
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

  // Head (down, cephalic), torso, buttocks.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 28, 22), mat)
  head.scale.set(0.95, 1.08, 1)
  head.position.set(0.02, -0.22, 0.01)
  group.add(head)
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 22), mat)
  chest.scale.set(0.105, 0.14, 0.09)
  chest.position.set(0, -0.06, 0)
  group.add(chest)
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), mat)
  belly.scale.set(0.095, 0.1, 0.085)
  belly.position.set(-0.01, 0.07, 0)
  group.add(belly)
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.082, 22, 18), mat)
  rump.position.set(-0.03, 0.17, -0.02)
  group.add(rump)
  group.add(tube([V(0.015, -0.14, 0.0), V(0.0, -0.1, 0.0), V(0.0, -0.1, 0.0)], 0.03, mat)) // neck
  group.add(tube([V(0.01, -0.12, -0.06), V(-0.05, 0.02, -0.075), V(-0.05, 0.15, -0.05)], 0.02, mat)) // spine ridge

  const addLimb = (side: 1 | -1, kind: 'leg' | 'arm') => {
    const pivot = new THREE.Group()
    const hip = kind === 'leg' ? V(side * 0.05, 0.16, 0.0) : V(side * 0.095, -0.11, 0.0)
    pivot.position.copy(hip)
    const rel =
      kind === 'leg'
        ? [V(0, 0, 0.0), V(side * 0.045, -0.07, 0.07), V(side * 0.02, -0.01, 0.12)]
        : [V(0, 0, 0), V(side * 0.02, 0.07, 0.06), V(-side * 0.04, 0.0, 0.1)]
    pivot.add(tube(rel, kind === 'leg' ? 0.028 : 0.02, mat))
    const end = new THREE.Mesh(new THREE.SphereGeometry(kind === 'leg' ? 0.032 : 0.026, 14, 12), mat)
    end.position.copy(rel[2])
    pivot.add(end)
    group.add(pivot)
    limbs.push({ pivot, base: 0, phase: side * 1.7 + (kind === 'leg' ? 0 : 2.4), amp: kind === 'leg' ? 0.5 : 0.28 })
  }
  addLimb(1, 'leg')
  addLimb(-1, 'leg')
  addLimb(1, 'arm')
  addLimb(-1, 'arm')

  return { group, limbs, chest }
}

export function ElectrodePlacementModel({
  height = 380,
  showElectrodes = true,
  showFetus = true,
  view = 'angle',
  autoRotate = false,
  channelStatus,
}: {
  height?: number
  showElectrodes?: boolean
  showFetus?: boolean
  view?: ViewPreset
  autoRotate?: boolean
  channelStatus?: Partial<Record<ChannelId, ChannelStatusInfo>>
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  const api = useRef<{
    setElectrodes: (v: boolean) => void
    setFetus: (v: boolean) => void
    setView: (v: ViewPreset) => void
    setAuto: (v: boolean) => void
  } | null>(null)
  const statusRef = useRef(channelStatus)
  statusRef.current = channelStatus
  const initial = useRef({ showElectrodes, showFetus, view, autoRotate })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setWebglFailed(true)
      return
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let width = container.clientWidth
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height)
    container.appendChild(renderer.domElement)
    renderer.domElement.style.touchAction = 'none'

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50)
    const v0 = VIEWS[initial.current.view]
    camera.position.set(...v0.pos)

    scene.add(new THREE.AmbientLight(0x9fb4c4, 0.75))
    const key = new THREE.DirectionalLight(0xdff7ff, 1.1)
    key.position.set(2, 3, 3)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0xa78bfa, 0.55)
    rim.position.set(-3, 1, -2)
    scene.add(rim)
    const fill = new THREE.PointLight(0x22e1f0, 0.5, 6)
    fill.position.set(0, -0.2, 1.8)
    scene.add(fill)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = false
    controls.minDistance = 1.5
    controls.maxDistance = 6
    controls.target.set(...v0.target)
    controls.autoRotate = initial.current.autoRotate && !reduce
    controls.autoRotateSpeed = 1.2

    // ---- torso shell -------------------------------------------------------
    const torso = buildTorso()
    const skinMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uMin: { value: Y_MIN }, uMax: { value: Y_MAX } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          vY = position.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uMin; uniform float uMax;
        varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
          float fade = smoothstep(uMin, uMin + 0.22, vY) * (1.0 - smoothstep(uMax - 0.22, uMax, vY));
          vec3 col = mix(vec3(0.20, 0.62, 0.74), vec3(0.55, 0.95, 1.0), f);
          gl_FragColor = vec4(col, (0.07 + 0.55 * f) * fade);
        }`,
    })
    const torsoMesh = new THREE.Mesh(torso.geometry, skinMat)
    torsoMesh.renderOrder = 4
    scene.add(torsoMesh)

    // Contour lines (every n-th ring + a few meridians) for a medical look.
    const linePts: number[] = []
    const P = torso.positions
    const at = (i: number, j: number) => [P[(i * (torso.seg + 1) + j) * 3], P[(i * (torso.seg + 1) + j) * 3 + 1], P[(i * (torso.seg + 1) + j) * 3 + 2]]
    for (let i = 8; i <= torso.rings - 8; i += 8) {
      for (let j = 0; j < torso.seg; j++) linePts.push(...at(i, j), ...at(i, j + 1))
    }
    for (let j = 0; j < torso.seg; j += 18) {
      for (let i = 8; i < torso.rings - 8; i++) linePts.push(...at(i, j), ...at(i + 1, j))
    }
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3))
    const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x22e1f0, transparent: true, opacity: 0.1, depthWrite: false }))
    lines.renderOrder = 5
    scene.add(lines)

    // ---- uterus, amniotic sac, fetus --------------------------------------
    const anatomy = new THREE.Group()
    anatomy.position.copy(UTERUS_CENTER)
    scene.add(anatomy)
    const uterus = new THREE.Mesh(
      buildUterusGeometry(1),
      new THREE.MeshPhysicalMaterial({ color: 0xb08cf5, transparent: true, opacity: 0.26, roughness: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    )
    uterus.renderOrder = 3
    anatomy.add(uterus)
    const sac = new THREE.Mesh(
      buildUterusGeometry(0.93),
      new THREE.MeshPhysicalMaterial({ color: 0x7fe3ee, transparent: true, opacity: 0.1, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    )
    sac.renderOrder = 2
    anatomy.add(sac)

    const fetalGroup = new THREE.Group()
    anatomy.add(fetalGroup)
    const fetalMat = new THREE.MeshStandardMaterial({ color: 0xf2d3b3, roughness: 0.6, metalness: 0, emissive: 0x6a432a, emissiveIntensity: 0.5 })
    const fetus = buildFetus(fetalMat)
    fetus.group.rotation.set(0.1, 0.35, 0.12)
    fetus.group.position.set(0, -0.02, 0.02)
    fetus.group.scale.setScalar(1.18)
    fetalGroup.add(fetus.group)

    // Placenta (anterior-fundal) + umbilical cord
    const placenta = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.03, 32),
      new THREE.MeshStandardMaterial({ color: 0x9a5470, roughness: 0.75, emissive: 0x2a1020, emissiveIntensity: 0.3 }),
    )
    const pn = new THREE.Vector3(0, 0.55 / UTERUS_RADII.y ** 2, -0.83 / UTERUS_RADII.z ** 2).normalize()
    placenta.position.set(0, 0.19, -0.23)
    placenta.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pn)
    fetalGroup.add(placenta)
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xd9b7a0, roughness: 0.6 })
    fetalGroup.add(tube([new THREE.Vector3(-0.01, 0.06, 0.0), new THREE.Vector3(0.07, 0.04, -0.05), new THREE.Vector3(0.1, 0.1, -0.11), new THREE.Vector3(0.04, 0.15, -0.15), new THREE.Vector3(0.0, 0.19, -0.21)], 0.011, cordMat))
    fetalGroup.visible = initial.current.showFetus

    // ---- electrodes --------------------------------------------------------
    const electrodes = new THREE.Group()
    electrodes.visible = initial.current.showElectrodes
    electrodes.renderOrder = 10
    scene.add(electrodes)
    torsoMesh.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    interface Marker { id: string; group: THREE.Group; normal: THREE.Vector3; disc: THREE.Mesh; ring: THREE.Mesh; mats: THREE.Material[] }
    const markers: Marker[] = []

    const labelTexture = (text: string, color: string) => {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')!
      g.fillStyle = 'rgba(8,14,22,0.88)'
      g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill()
      g.lineWidth = 8; g.strokeStyle = color; g.stroke()
      g.fillStyle = '#fff'; g.font = '700 64px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(text, 64, 68)
      return new THREE.CanvasTexture(c)
    }

    for (const pt of ELECTRODE_POINTS) {
      const approach = new THREE.Vector3(...pt.approach).normalize()
      const origin = new THREE.Vector3(pt.anchor[0], pt.anchor[1], 0).add(approach.clone().multiplyScalar(2.2))
      if (Math.abs(approach.z) < 0.99) origin.set(approach.x * 2.2, pt.anchor[1], approach.z * 2.2)
      ray.set(origin, approach.clone().negate())
      const hit = ray.intersectObject(torsoMesh)[0]
      if (!hit) continue
      const normal = (hit.face?.normal.clone() ?? approach.clone()).normalize()
      if (normal.dot(approach) < 0) normal.negate()
      const hex = pt.role === 'reference' ? '#F4F7FA' : CHANNEL_COLORS[pt.id as ChannelId]
      const color = new THREE.Color(hex)
      const discMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.35, transparent: true })
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 28), discMat)
      const ringMat = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.good, transparent: true })
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 8, 40), ringMat)
      ring.rotation.x = Math.PI / 2
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(pt.short, hex), depthTest: false, transparent: true }))
      sprite.scale.set(0.095, 0.095, 1)
      sprite.position.set(0, 0.11, 0)
      sprite.renderOrder = 12
      const g = new THREE.Group()
      g.add(disc, ring, sprite)
      g.position.copy(hit.point).addScaledVector(normal, 0.012)
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)
      // sprite offset should be along the normal in world space → handled by group rotation (local +y == normal)
      disc.userData.id = pt.id
      electrodes.add(g)
      markers.push({ id: pt.id, group: g, normal, disc, ring, mats: [discMat, ringMat, sprite.material] })
    }

    // ---- interaction -------------------------------------------------------
    const pointer = new THREE.Vector2()
    let hoverId: string | null = null
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect()
      pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(pointer, camera)
      const hit = electrodes.visible ? ray.intersectObjects(markers.map((m) => m.disc))[0] : undefined
      const id = (hit?.object.userData.id as string) ?? null
      if (id !== hoverId) {
        hoverId = id
        setHoveredId(id)
      }
      renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
      if (tooltipRef.current) {
        tooltipRef.current.style.left = `${Math.min(e.clientX - rect.left + 14, rect.width - 232)}px`
        tooltipRef.current.style.top = `${Math.max(e.clientY - rect.top - 8, 4)}px`
      }
    }
    const onLeave = () => { hoverId = null; setHoveredId(null) }
    const onClick = () => setPinnedId(hoverId)
    renderer.domElement.addEventListener('pointermove', onMove)
    renderer.domElement.addEventListener('pointerleave', onLeave)
    renderer.domElement.addEventListener('click', onClick)

    const ro = new ResizeObserver(() => {
      width = container.clientWidth
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    ro.observe(container)

    let tween: gsap.core.Tween | null = null
    api.current = {
      setElectrodes: (v) => { electrodes.visible = v },
      setFetus: (v) => { fetalGroup.visible = v },
      setAuto: (v) => { controls.autoRotate = v && !reduce },
      setView: (v) => {
        tween?.kill()
        const target = VIEWS[v]
        const from = { px: camera.position.x, py: camera.position.y, pz: camera.position.z, tx: controls.target.x, ty: controls.target.y, tz: controls.target.z }
        const wasAuto = controls.autoRotate
        controls.autoRotate = false
        tween = gsap.to(from, {
          px: target.pos[0], py: target.pos[1], pz: target.pos[2], tx: target.target[0], ty: target.target[1], tz: target.target[2],
          duration: reduce ? 0 : 0.9, ease: 'power3.inOut',
          onUpdate: () => { camera.position.set(from.px, from.py, from.pz); controls.target.set(from.tx, from.ty, from.tz) },
          onComplete: () => { controls.autoRotate = wasAuto },
        })
      },
    }

    // ---- animation ---------------------------------------------------------
    let frame = 0
    const clock = new THREE.Clock()
    const camDir = new THREE.Vector3()
    const animate = () => {
      frame = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      if (!reduce && fetalGroup.visible) {
        fetalGroup.rotation.z = Math.sin(t * 0.35) * 0.05
        fetalGroup.rotation.x = Math.sin(t * 0.27 + 1) * 0.04
        fetalGroup.position.y = Math.sin(t * 0.8) * 0.004
        fetus.chest.scale.set(0.105 * (1 + Math.sin(t * 1.4) * 0.012), 0.14, 0.09)
        for (const l of fetus.limbs) {
          const burst = Math.pow(Math.max(0, Math.sin(t * 0.55 + l.phase)), 6) // occasional kicks
          l.pivot.rotation.x = -l.amp * burst + Math.sin(t * 0.9 + l.phase) * 0.04
          l.pivot.rotation.z = Math.sin(t * 0.7 + l.phase) * 0.03
        }
      }
      // Status colouring + fade markers that face away from the camera.
      const status = statusRef.current
      for (const m of markers) {
        const info = status?.[m.id as ChannelId]
        const col = info ? STATUS_COLOR[info.status] : m.id === 'ref' ? 0xf4f7fa : STATUS_COLOR.good
        ;(m.ring.material as THREE.MeshBasicMaterial).color.setHex(col)
        camDir.copy(camera.position).sub(m.group.position).normalize()
        const facing = THREE.MathUtils.clamp(m.normal.dot(camDir) * 2 + 0.35, 0.18, 1)
        m.mats.forEach((mat) => ((mat as THREE.Material & { opacity: number }).opacity = facing))
        m.group.scale.setScalar(1 + (reduce ? 0 : Math.sin(t * 2 + m.group.position.y * 9) * 0.05))
      }
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(frame)
      tween?.kill()
      ro.disconnect()
      renderer.domElement.removeEventListener('pointermove', onMove)
      renderer.domElement.removeEventListener('pointerleave', onLeave)
      renderer.domElement.removeEventListener('click', onClick)
      controls.dispose()
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.geometry) mesh.geometry.dispose()
        const m = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(m)) m.forEach((x) => x.dispose())
        else if (m) {
          const mm = m as THREE.SpriteMaterial
          mm.map?.dispose()
          m.dispose()
        }
      })
      renderer.dispose()
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement)
      api.current = null
    }
  }, [height])

  useEffect(() => api.current?.setElectrodes(showElectrodes), [showElectrodes])
  useEffect(() => api.current?.setFetus(showFetus), [showFetus])
  useEffect(() => api.current?.setView(view), [view])
  useEffect(() => api.current?.setAuto(autoRotate), [autoRotate])

  const activeId = hoveredId ?? pinnedId
  const active = ELECTRODE_POINTS.find((p) => p.id === activeId)
  const info = active ? channelStatus?.[active.id as ChannelId] : undefined

  if (webglFailed) {
    return (
      <div style={{ height }} className="flex items-center justify-center rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-center text-sm text-ink-muted">
        3D view needs WebGL, which isn’t available in this browser. Electrode positions are listed below.
      </div>
    )
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full cursor-grab overflow-hidden rounded-2xl border border-border-subtle bg-[radial-gradient(ellipse_at_50%_35%,rgb(var(--c-surface-elevated)),rgb(var(--c-base)))]"
      />
      <div
        ref={tooltipRef}
        role="status"
        className={`pointer-events-none absolute z-10 w-56 rounded-xl border border-border bg-surface-elevated/95 p-3 text-xs shadow-xl backdrop-blur transition-opacity duration-150 ${hoveredId ? 'opacity-100' : 'opacity-0'}`}
      >
        {active && (
          <>
            <p className="font-semibold text-ink">
              {active.role === 'reference' ? 'Reference electrode' : `Channel ${active.short}`}
            </p>
            <p className="mt-0.5 text-ink-muted">{active.location}</p>
            {active.role === 'signal' && (
              <div className="mt-2 flex items-center gap-2 border-t border-border-subtle pt-2">
                <span className={`h-2 w-2 rounded-full ${info ? { good: 'bg-status-normal', fair: 'bg-status-warning', poor: 'bg-status-critical' }[info.status] : 'bg-status-disconnected'}`} />
                <span className="capitalize text-ink">{info ? `${info.status} signal` : 'No signal data'}</span>
                {info && <span className="ml-auto font-mono text-ink-faint">{info.snrDb.toFixed(1)} dB</span>}
              </div>
            )}
          </>
        )}
      </div>
      <p className="pointer-events-none absolute bottom-2 left-3 rounded bg-base/70 px-1.5 py-0.5 text-[10px] text-ink-faint backdrop-blur-sm">
        Drag to rotate · scroll to zoom · hover or click an electrode
      </p>
    </div>
  )
}

export { CHANNEL_IDS }
