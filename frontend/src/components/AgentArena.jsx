import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Line, MeshReflectorMaterial } from '@react-three/drei'
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CubicBezierCurve3,
  HalfFloatType,
  MathUtils,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { FastForward, Play, RotateCcw, Sparkles, X } from 'lucide-react'
import './AgentArena.css'

// Perspective depth staircase: 3 reviewers in a front arc, Consensus, Cross-debate, Judge stepping back and up
const NODE_POSITIONS = [
  [-2.9, 0.42, 2.15],
  [0, 0.48, 3.05],
  [2.9, 0.42, 2.15],
  [0, 0.65, -0.35],
  [0, 0.92, -3.1],
  [0, 1.28, -5.85],
]

const FLOOR_Y = -0.35
const INTRO_DURATION = 2.1
const INTRO_START_POS = new Vector3(-3.6, 5.15, 11.2)
const INTRO_START_TARGET = new Vector3(0.35, 0.45, -1.55)
const DEFAULT_CAM_POS = new Vector3(0, 4.35, 8.85)
const DEFAULT_TARGET = new Vector3(0, 0.28, -1.1)

const COLORS = {
  idle: '#908aba',
  live: '#35eaff',
  done: '#43f3bd',
  skipped: '#79839d',
  error: '#ff526e',
}

const VERDICT_TONE = {
  GO: '#43f3bd',
  ITERATE: '#fbbf24',
  'NO-GO': '#ff526e',
}

const tint = (node) => (node.alert ? COLORS.error : COLORS[node.state] || COLORS.idle)

function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return null
  const val = Number(ms)
  return val < 1000 ? `${Math.round(val)}ms` : `${(val / 1000).toFixed(2)}s`
}

function getScoreBadge(node, isJudge) {
  if (isJudge && node.overallScore != null) return `${Number(node.overallScore).toFixed(2)}/10`
  if (node.revisedScore != null) return `${Number(node.revisedScore).toFixed(1)}/10`
  if (node.score != null) return `${Number(node.score).toFixed(1)}/10`
  return null
}

function useReducedMotionPreference() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return reduced
}

function FpsMonitor({ visible, qualityMode, manualQuality, onAutoDowngrade, onFpsSample }) {
  const mountTimeRef = useRef(0)
  const lastTickRef = useRef(0)
  const accFramesRef = useRef(0)
  const accMsRef = useRef(0)
  const lowStreakRef = useRef(0)

  useEffect(() => {
    mountTimeRef.current = performance.now()
    lastTickRef.current = 0
    accFramesRef.current = 0
    accMsRef.current = 0
    lowStreakRef.current = 0
  }, [visible, qualityMode])

  useFrame(() => {
    const now = performance.now()
    const prev = lastTickRef.current
    lastTickRef.current = now
    if (!prev) return

    // Skip initial 400ms shader/scene warmup so startup JIT doesn't skew FPS
    if (now - mountTimeRef.current < 400) return

    const dt = now - prev
    // Sample continuous active frames only; ignore idle demand gaps or hidden pauses
    if (dt <= 1 || dt >= 200) return

    accFramesRef.current += 1
    accMsRef.current += dt

    if (accMsRef.current >= 950 && accFramesRef.current >= 10) {
      const fps = Math.max(1, Math.round((accFramesRef.current * 1000) / accMsRef.current))
      onFpsSample(fps)
      if (!manualQuality && qualityMode === 'high') {
        if (fps < 28) {
          lowStreakRef.current += 1
          if (fps < 20 || lowStreakRef.current >= 2) {
            onAutoDowngrade()
          }
        } else {
          lowStreakRef.current = 0
        }
      }
      accFramesRef.current = 0
      accMsRef.current = 0
    }
  })

  return null
}

function BloomComposer() {
  const { gl, scene, camera, size } = useThree()
  const composerRef = useRef(null)
  const bloomRef = useRef(null)

  useEffect(() => {
    const pixelRatio = gl.getPixelRatio()
    const currentSize = gl.getSize(new Vector2())
    const width = Math.max(1, currentSize.x)
    const height = Math.max(1, currentSize.y)
    const target = new WebGLRenderTarget(
      Math.max(1, Math.floor(width * pixelRatio)),
      Math.max(1, Math.floor(height * pixelRatio)),
      { type: HalfFloatType, samples: 0 }
    )
    const composer = new EffectComposer(gl, target)
    composer.setPixelRatio(pixelRatio)
    composer.setSize(width, height)

    const renderPass = new RenderPass(scene, camera)
    const bloomPass = new UnrealBloomPass(new Vector2(width, height), 0.46, 0.6, 0.86)
    const outputPass = new OutputPass()

    composer.addPass(renderPass)
    composer.addPass(bloomPass)
    composer.addPass(outputPass)

    composerRef.current = composer
    bloomRef.current = bloomPass

    return () => {
      composerRef.current = null
      bloomRef.current = null
      gl.setRenderTarget(null)
      bloomPass.dispose()
      composer.dispose()
      target.dispose()
    }
  }, [gl, scene, camera])

  useEffect(() => {
    if (!composerRef.current || !bloomRef.current) return
    composerRef.current.setPixelRatio(gl.getPixelRatio())
    composerRef.current.setSize(size.width, size.height)
    bloomRef.current.resolution.set(size.width, size.height)
  }, [gl, size.width, size.height])

  useFrame(() => {
    composerRef.current?.render()
  }, 1)

  return null
}

function BackgroundParticles({ count = 110, reducedMotion }) {
  const pointsRef = useRef(null)

  const dotTexture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(180,225,255,0.55)')
    grad.addColorStop(1, 'rgba(120,140,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 32, 32)
    return new CanvasTexture(canvas)
  }, [])

  useEffect(() => () => dotTexture.dispose(), [dotTexture])

  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const palette = [new Color('#5eead4'), new Color('#38bdf8'), new Color('#a78bfa')]
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453
      const s2 = Math.sin(i * 78.233) * 43758.5453
      const s3 = Math.sin(i * 39.425) * 43758.5453
      const r1 = s1 - Math.floor(s1)
      const r2 = s2 - Math.floor(s2)
      const r3 = s3 - Math.floor(s3)
      pos[i * 3] = (r1 - 0.5) * 18
      pos[i * 3 + 1] = 0.25 + r2 * 4.8
      pos[i * 3 + 2] = 4.2 - r3 * 14.5
      const c = palette[i % palette.length]
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    return { positions: pos, colors: col }
  }, [count])

  useFrame(({ clock }) => {
    if (reducedMotion || !pointsRef.current) return
    const t = clock.elapsedTime * 0.08
    pointsRef.current.rotation.y = Math.sin(t) * 0.07
    pointsRef.current.position.y = Math.sin(t * 1.4) * 0.09
  })

  return (
    <points ref={pointsRef} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={dotTexture}
        size={0.14}
        sizeAttenuation
        transparent
        opacity={0.44}
        vertexColors
        blending={AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

function ReflectiveFloor({ reflective }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, -1.5]}>
        <planeGeometry args={[38, 38]} />
        {reflective ? (
          <MeshReflectorMaterial
            blur={[240, 80]}
            resolution={512}
            mixBlur={1}
            mixStrength={22}
            roughness={0.62}
            depthScale={0.75}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.35}
            color="#090e20"
            metalness={0.58}
            mirror={0.45}
          />
        ) : (
          <meshStandardMaterial color="#090e20" roughness={0.86} metalness={0.22} />
        )}
      </mesh>
      <Grid
        position={[0, FLOOR_Y + 0.008, -1.5]}
        args={[32, 32]}
        cellSize={0.9}
        cellThickness={0.6}
        cellColor="#344586"
        sectionSize={3.6}
        sectionThickness={1.05}
        sectionColor="#7366ff"
        fadeDistance={21}
        fadeStrength={2.2}
      />
    </group>
  )
}

function Link({ start, end, source, target, bypass, guideOnly = false, reducedMotion, bloomEnabled }) {
  const spark = useRef()
  const curve = useMemo(() => {
    if (bypass) {
      return new CubicBezierCurve3(
        start,
        new Vector3(start.x + 2.3, start.y + 0.85, start.z - 1.6),
        new Vector3(end.x + 2.3, end.y + 0.85, end.z + 1.6),
        end
      )
    }
    const midZ = (start.z + end.z) / 2
    const midY = Math.max(start.y, end.y) + 0.24
    return new CubicBezierCurve3(
      start,
      new Vector3(start.x * 0.55, midY, midZ + 0.35),
      new Vector3(end.x * 0.55, midY, midZ - 0.35),
      end
    )
  }, [start, end, bypass])

  const points = useMemo(() => curve.getPoints(36), [curve])
  const live = !guideOnly && (source.state === 'live' || target.state === 'live')
  const color = guideOnly
    ? COLORS.skipped
    : live
    ? tint(target.state === 'live' ? target : source)
    : tint(target)

  useFrame(({ clock }) => {
    if (!spark.current || !live) return
    spark.current.children.forEach((obj, i) => {
      const progress = reducedMotion ? (i + 0.5) / 3 : (clock.elapsedTime * 0.48 + i / 3) % 1
      curve.getPoint(progress, obj.position)
    })
  })

  return (
    <>
      <Line
        points={points}
        color={color}
        transparent
        opacity={guideOnly ? 0.18 : live ? 0.9 : 0.45}
        lineWidth={guideOnly ? 1 : live ? 2.1 : 1.5}
        dashed={guideOnly || target.state === 'skipped'}
        dashSize={0.22}
        gapSize={0.18}
      />
      {live && (
        <group ref={spark}>
          {[0, 1, 2].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.065, 10, 8]} />
              <meshBasicMaterial color={color} toneMapped={!bloomEnabled} />
            </mesh>
          ))}
        </group>
      )}
    </>
  )
}

function Beacon({
  position,
  node,
  index,
  selected,
  hovered,
  onHover,
  onSelect,
  judgeRevealAt,
  reducedMotion,
  bloomEnabled,
  anchorRefs,
}) {
  const gem = useRef()
  const shockRing = useRef()
  const { invalidate } = useThree()

  const color = tint(node)
  const isLive = node.state === 'live'
  const isDone = node.state === 'done'
  const isJudge = index === 5
  const activeBloom = isLive || selected || Boolean(node.alert)
  const useEmissiveBloom = bloomEnabled && activeBloom
  const pedestalY = FLOOR_Y - position.y + 0.02

  useFrame(({ clock }) => {
    if (!gem.current) return
    if (!reducedMotion && isLive) {
      gem.current.rotation.y = clock.elapsedTime * 1.45
      gem.current.position.y = Math.sin(clock.elapsedTime * 3.2 + index) * 0.06
      gem.current.scale.setScalar(1 + 0.11 * Math.sin(clock.elapsedTime * 4.5))
    } else {
      gem.current.rotation.y = 0.55 + index * 0.25
      gem.current.position.y = 0
      gem.current.scale.setScalar(selected || hovered ? 1.12 : 1)
    }

    if (isJudge && shockRing.current && judgeRevealAt) {
      const elapsed = (performance.now() - judgeRevealAt) / 1000
      if (elapsed >= 0 && elapsed < 1.8 && !reducedMotion) {
        const p = elapsed / 1.8
        shockRing.current.visible = true
        shockRing.current.scale.setScalar(1 + p * 2.6)
        shockRing.current.material.opacity = (1 - p) * 0.85
        invalidate()
      } else {
        shockRing.current.visible = false
      }
    } else if (shockRing.current) {
      shockRing.current.visible = false
    }
  })

  return (
    <group position={position}>
      {/* 3D label anchor tracked directly by the same-root projected label overlay */}
      <group
        position={[0, -0.64, 0]}
        ref={(obj) => {
          anchorRefs.current[index] = obj
        }}
      />

      {/* Floor pedestal */}
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, pedestalY, 0]}>
        <mesh>
          <circleGeometry args={[0.56, 40]} />
          <meshBasicMaterial color="#10152b" transparent opacity={0.85} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.56, selected || hovered ? 0.036 : 0.02, 8, 48]} />
          <meshBasicMaterial color={color} toneMapped={!useEmissiveBloom} />
        </mesh>
        <mesh position={[0, 0, 0.005]}>
          <ringGeometry args={[0.66, 0.69, 48]} />
          <meshBasicMaterial color={color} transparent opacity={activeBloom ? 0.58 : 0.25} />
        </mesh>
        {isJudge && (
          <mesh ref={shockRing} visible={false} position={[0, 0, 0.01]}>
            <ringGeometry args={[0.64, 0.74, 48]} />
            <meshBasicMaterial
              color={VERDICT_TONE[node.verdict] || color}
              transparent
              opacity={0}
              toneMapped={!bloomEnabled}
            />
          </mesh>
        )}
      </group>

      {/* Node crystal */}
      <mesh
        ref={gem}
        rotation={[0.35, 0.55, 0.14]}
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(node.name)
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          onHover('')
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onSelect(node.name)
        }}
      >
        {index < 3 ? (
          <icosahedronGeometry args={[0.38, 0]} />
        ) : index === 3 ? (
          <boxGeometry args={[0.5, 0.5, 0.5]} />
        ) : index === 4 ? (
          <torusKnotGeometry args={[0.25, 0.08, 64, 8]} />
        ) : (
          <octahedronGeometry args={[0.48, 0]} />
        )}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={
            useEmissiveBloom
              ? isLive
                ? 1.8
                : selected
                ? 1.4
                : 1.25
              : activeBloom
              ? 0.85
              : isDone
              ? 0.45
              : 0.16
          }
          toneMapped={!useEmissiveBloom}
          metalness={0.35}
          roughness={0.22}
          flatShading
        />
      </mesh>

      {/* Soft halo for active/selected nodes */}
      {activeBloom && (
        <mesh scale={1.55}>
          <sphereGeometry args={[0.36, 16, 12]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={isLive ? 0.18 : 0.11}
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={!bloomEnabled}
          />
        </mesh>
      )}
    </group>
  )
}

function CameraRig({
  focusIndex,
  points,
  orbitRef,
  parallaxRef,
  isDraggingRef,
  resetNonce,
  reducedMotion,
  introActive,
  onIntroComplete,
  containerRef,
  hudRef,
  detailPanelRef,
  anchorRefs,
  labelSlotRefs,
  revealActive,
}) {
  const { camera, size, invalidate } = useThree()
  const currentTarget = useRef(DEFAULT_TARGET.clone())
  const desiredPos = useRef(DEFAULT_CAM_POS.clone())
  const desiredTarget = useRef(DEFAULT_TARGET.clone())
  const offsetVec = useRef(new Vector3())
  const introStartRef = useRef(0)
  const introDoneRef = useRef(false)
  const worldVec = useRef(new Vector3())
  const projVec = useRef(new Vector3())
  const camDir = useRef(new Vector3())
  const deltaVec = useRef(new Vector3())
  const itemsScratch = useRef([])

  useEffect(() => {
    if (introActive) {
      introStartRef.current = performance.now()
      introDoneRef.current = false
    }
    invalidate()
  }, [focusIndex, resetNonce, introActive, revealActive, invalidate])

  const resolveLabelPositions = useCallback(() => {
    const slots = labelSlotRefs.current
    const anchors = anchorRefs.current
    if (!slots || !anchors || size.width <= 0 || size.height <= 0) return

    const containerRect = containerRef.current?.getBoundingClientRect()
    const hudHeight = hudRef.current?.offsetHeight || 48
    const topBound = hudHeight + 18
    const bottomBound = size.height - (revealActive ? 94 : 16)

    const panelEl = detailPanelRef.current
    let panelBox = null
    if (panelEl && containerRect) {
      const pr = panelEl.getBoundingClientRect()
      panelBox = {
        left: pr.left - containerRect.left - 10,
        top: pr.top - containerRect.top - 10,
        right: pr.right - containerRect.left + 10,
        bottom: pr.bottom - containerRect.top + 10,
      }
    }

    camera.getWorldDirection(camDir.current)
    const items = itemsScratch.current
    items.length = 0

    for (let i = 0; i < points.length; i++) {
      const slotEl = slots[i]
      if (!slotEl) continue

      const anchorObj = anchors[i]
      if (anchorObj) {
        anchorObj.updateWorldMatrix(true, false)
        anchorObj.getWorldPosition(worldVec.current)
      } else {
        worldVec.current.copy(points[i]).setY(points[i].y - 0.64)
      }

      // Hide labels behind the camera so inverted NDC coordinates never appear
      deltaVec.current.copy(worldVec.current).sub(camera.position)
      const forwardDist = deltaVec.current.dot(camDir.current)
      if (forwardDist <= 0.25) {
        slotEl.style.visibility = 'hidden'
        slotEl.style.opacity = '0'
        slotEl.style.pointerEvents = 'none'
        continue
      }

      projVec.current.copy(worldVec.current).project(camera)
      if (projVec.current.z > 1) {
        slotEl.style.visibility = 'hidden'
        slotEl.style.opacity = '0'
        slotEl.style.pointerEvents = 'none'
        continue
      }

      const btn = slotEl.firstElementChild
      const w = (btn?.offsetWidth || 128) + 6
      const h = (btn?.offsetHeight || 38) + 4

      const rawX = (projVec.current.x * 0.5 + 0.5) * size.width
      const rawY = (-projVec.current.y * 0.5 + 0.5) * size.height

      const minX = 12 + w / 2
      const minY = topBound + h / 2
      const maxY = Math.max(minY, bottomBound - h / 2)
      const y = MathUtils.clamp(rawY, minY, maxY)

      // Restrict right boundary to stay clear of an open detail panel on the right
      const panelBlocksRow = panelBox && y + h / 2 > panelBox.top && y - h / 2 < panelBox.bottom
      const rowRightEdge = panelBlocksRow ? panelBox.left : size.width - 12
      const maxX = Math.max(minX, rowRightEdge - w / 2)
      const x = MathUtils.clamp(rawX, minX, maxX)

      // If the panel fills too much horizontal width for a far-right label, hide cleanly
      const hiddenBehindPanel = Boolean(panelBlocksRow && x + w / 2 > panelBox.left + 2)

      items.push({
        index: i,
        slotEl,
        x,
        y,
        w,
        h,
        minX,
        maxX,
        minY,
        maxY,
        hiddenBehindPanel,
      })
    }

    // Sort top-to-bottom on screen and separate any colliding pills
    items.sort((a, b) => a.y - b.y)
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < items.length; i++) {
        const a = items[i]
        if (a.hiddenBehindPanel) continue
        for (let j = i + 1; j < items.length; j++) {
          const b = items[j]
          if (b.hiddenBehindPanel) continue

          const overlapX = (a.w + b.w) / 2 + 8 - Math.abs(a.x - b.x)
          const overlapY = (a.h + b.h) / 2 + 6 - Math.abs(a.y - b.y)
          if (overlapX > 0 && overlapY > 0) {
            if (overlapY <= overlapX * 0.85) {
              const shift = overlapY + 2
              if (b.y + shift <= b.maxY) {
                b.y += shift
              } else if (a.y - shift >= a.minY) {
                a.y -= shift
              } else {
                const half = shift * 0.5
                a.y = Math.max(a.minY, a.y - half)
                b.y = Math.min(b.maxY, b.y + half)
              }
            } else {
              const dir = b.x >= a.x ? 1 : -1
              const shiftX = Math.min(overlapX * 0.65 + 4, 38)
              b.x = MathUtils.clamp(b.x + dir * shiftX, b.minX, b.maxX)
              a.x = MathUtils.clamp(a.x - dir * shiftX * 0.5, a.minX, a.maxX)
            }
          }
        }
      }
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      it.y = MathUtils.clamp(it.y, it.minY, it.maxY)
      const panelBlocksFinal = panelBox && it.y + it.h / 2 > panelBox.top && it.y - it.h / 2 < panelBox.bottom
      const finalRightEdge = panelBlocksFinal ? panelBox.left : size.width - 12
      const finalMaxX = Math.max(it.minX, finalRightEdge - it.w / 2)
      it.x = MathUtils.clamp(it.x, it.minX, finalMaxX)

      let blocked = it.hiddenBehindPanel || Boolean(panelBlocksFinal && it.x + it.w / 2 > panelBox.left - 1)
      if (!blocked) {
        for (let prev = 0; prev < i; prev++) {
          const placed = items[prev]
          if (placed._hidden) continue
          const ox = (it.w + placed.w) / 2 + 4 - Math.abs(it.x - placed.x)
          const oy = (it.h + placed.h) / 2 + 4 - Math.abs(it.y - placed.y)
          if (ox > 0 && oy > 0) {
            if (it.index !== focusIndex) {
              blocked = true
              break
            } else {
              placed._hidden = true
              placed.slotEl.style.visibility = 'hidden'
              placed.slotEl.style.opacity = '0'
              placed.slotEl.style.pointerEvents = 'none'
            }
          }
        }
      }
      it._hidden = blocked

      if (blocked) {
        it.slotEl.style.visibility = 'hidden'
        it.slotEl.style.opacity = '0'
        it.slotEl.style.pointerEvents = 'none'
        continue
      }

      it.slotEl.style.visibility = 'visible'
      it.slotEl.style.opacity = '1'
      it.slotEl.style.pointerEvents = 'auto'
      it.slotEl.style.transform = `translate3d(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px, 0) translate(-50%, -50%)`
    }
  }, [camera, size.width, size.height, points, focusIndex, revealActive, containerRef, hudRef, detailPanelRef, anchorRefs, labelSlotRefs])

  useFrame((_, delta) => {
    if (introActive && !reducedMotion) {
      if (!introStartRef.current) introStartRef.current = performance.now()
      const elapsed = (performance.now() - introStartRef.current) / 1000
      const t = Math.min(1, elapsed / INTRO_DURATION)
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

      camera.position.lerpVectors(INTRO_START_POS, DEFAULT_CAM_POS, ease)
      currentTarget.current.lerpVectors(INTRO_START_TARGET, DEFAULT_TARGET, ease)
      camera.lookAt(currentTarget.current)
      camera.updateMatrixWorld()
      resolveLabelPositions()

      if (t >= 1 && !introDoneRef.current) {
        introDoneRef.current = true
        onIntroComplete()
      } else {
        invalidate()
      }
      return
    }

    const targetBase =
      focusIndex >= 0 && points[focusIndex]
        ? desiredTarget.current.copy(points[focusIndex]).add(new Vector3(0, 0.1, 0))
        : desiredTarget.current.copy(DEFAULT_TARGET)

    const focusOffsetX = size.width < 780 ? -0.65 : -0.95
    const focusOffsetZ = size.width < 780 ? 3.95 : 3.7
    const baseCam =
      focusIndex >= 0 && points[focusIndex]
        ? offsetVec.current.set(focusOffsetX, 1.45, focusOffsetZ)
        : offsetVec.current.copy(DEFAULT_CAM_POS).sub(DEFAULT_TARGET)

    const yaw = orbitRef.current.yaw
    const pitch = orbitRef.current.pitch

    const cosY = Math.cos(yaw)
    const sinY = Math.sin(yaw)
    const rx = baseCam.x * cosY + baseCam.z * sinY
    const rz = -baseCam.x * sinY + baseCam.z * cosY

    const cosP = Math.cos(pitch)
    const sinP = Math.sin(pitch)
    const ry = baseCam.y * cosP - rz * sinP
    const rzz = baseCam.y * sinP + rz * cosP

    const px = !reducedMotion && !isDraggingRef.current ? parallaxRef.current.x * 0.38 : 0
    const py = !reducedMotion && !isDraggingRef.current ? -parallaxRef.current.y * 0.2 : 0

    desiredPos.current.set(targetBase.x + rx + px, Math.max(0.95, targetBase.y + ry + py), targetBase.z + rzz)

    const alpha = reducedMotion ? 1 : 1 - Math.exp(-6.2 * Math.min(delta, 0.1))
    camera.position.lerp(desiredPos.current, alpha)
    currentTarget.current.lerp(targetBase, alpha)
    camera.lookAt(currentTarget.current)
    camera.updateMatrixWorld()
    resolveLabelPositions()

    if (
      !reducedMotion &&
      (camera.position.distanceTo(desiredPos.current) > 0.004 ||
        currentTarget.current.distanceTo(targetBase) > 0.004)
    ) {
      invalidate()
    }
  })

  return null
}

function Network({
  nodes,
  selected,
  hoveredName,
  onHover,
  onSelect,
  onFailure,
  orbitRef,
  parallaxRef,
  isDraggingRef,
  resetNonce,
  judgeRevealAt,
  reducedMotion,
  qualityMode,
  manualQuality,
  onAutoDowngrade,
  onFpsSample,
  visible,
  introActive,
  onIntroComplete,
  containerRef,
  hudRef,
  detailPanelRef,
  anchorRefs,
  labelSlotRefs,
  revealActive,
}) {
  const canvas = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const handleLoss = () => {
      if (canvas.isConnected) onFailure()
    }
    canvas.addEventListener('webglcontextlost', handleLoss)
    return () => canvas.removeEventListener('webglcontextlost', handleLoss)
  }, [canvas, onFailure])

  const points = useMemo(() => NODE_POSITIONS.map(([x, y, z]) => new Vector3(x, y, z)), [])
  const skipped = nodes[4]?.state === 'skipped'
  const links = useMemo(
    () => [
      [0, 3],
      [1, 3],
      [2, 3],
      ...(skipped ? [[3, 5]] : [[3, 4], [4, 5]]),
    ],
    [skipped]
  )
  const focusIndex = useMemo(() => nodes.findIndex((n) => n.name === selected), [nodes, selected])
  const highQuality = qualityMode === 'high'

  return (
    <>
      <color attach="background" args={['#060917']} />
      <fog attach="fog" args={['#060917', 11, 25]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 8, 5]} intensity={2.4} color="#e2e8ff" />
      <directionalLight position={[-5, 3, 2]} color="#9d85ff" intensity={1.7} />
      <pointLight position={[0, 3.2, -5.8]} color="#38bdf8" intensity={1.8} distance={10} />

      <FpsMonitor
        visible={visible}
        qualityMode={qualityMode}
        manualQuality={manualQuality}
        onAutoDowngrade={onAutoDowngrade}
        onFpsSample={onFpsSample}
      />

      <BackgroundParticles count={highQuality ? 110 : 55} reducedMotion={reducedMotion} />
      <ReflectiveFloor reflective={highQuality} />

      {links.map(([a, b]) => (
        <Link
          key={`${a}-${b}`}
          start={points[a]}
          end={points[b]}
          source={nodes[a]}
          target={nodes[b]}
          bypass={skipped && b === 5}
          reducedMotion={reducedMotion}
          bloomEnabled={highQuality}
        />
      ))}
      {skipped && (
        <Link
          start={points[3]}
          end={points[4]}
          source={nodes[3]}
          target={nodes[4]}
          guideOnly
          reducedMotion={reducedMotion}
          bloomEnabled={highQuality}
        />
      )}

      {nodes.map((node, i) => (
        <Beacon
          key={node.name}
          position={points[i]}
          node={node}
          index={i}
          selected={selected === node.name}
          hovered={hoveredName === node.name}
          onHover={onHover}
          onSelect={onSelect}
          judgeRevealAt={judgeRevealAt}
          reducedMotion={reducedMotion}
          bloomEnabled={highQuality}
          anchorRefs={anchorRefs}
        />
      ))}

      <CameraRig
        focusIndex={focusIndex}
        points={points}
        orbitRef={orbitRef}
        parallaxRef={parallaxRef}
        isDraggingRef={isDraggingRef}
        resetNonce={resetNonce}
        reducedMotion={reducedMotion}
        introActive={introActive}
        onIntroComplete={onIntroComplete}
        containerRef={containerRef}
        hudRef={hudRef}
        detailPanelRef={detailPanelRef}
        anchorRefs={anchorRefs}
        labelSlotRefs={labelSlotRefs}
        revealActive={revealActive}
      />
      {highQuality && <BloomComposer />}
    </>
  )
}

function ScoreRevealCard({ judgeNode, reducedMotion, onInspectJudge, onDismiss }) {
  const targetScore = Number(judgeNode.overallScore)
  const [displayScore, setDisplayScore] = useState(reducedMotion ? targetScore : 0)

  useEffect(() => {
    if (reducedMotion || Number.isNaN(targetScore)) {
      setDisplayScore(targetScore)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 950
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplayScore(targetScore * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [targetScore, reducedMotion])

  const verdict = judgeNode.verdict || 'VERDICT'
  const tone = VERDICT_TONE[verdict] || COLORS.done

  return (
    <div
      className="arena-score-reveal"
      role="status"
      aria-live="polite"
      style={{ '--verdict-tone': tone }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="arena-reveal-score">
          <span>{Number.isNaN(displayScore) ? '—' : displayScore.toFixed(2)}</span>
          <small>/ 10</small>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="arena-verdict-pill">{verdict}</span>
            <span className="text-[11px] text-slate-300 font-medium inline-flex items-center gap-1">
              <Sparkles size={11} className="text-cyan-300" /> Judge verdict ready
            </span>
          </div>
          <p className="text-xs text-slate-300/90 mt-1 line-clamp-2">{judgeNode.detail}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button type="button" className="arena-reveal-cta" onClick={onInspectJudge}>
          Inspect
        </button>
        <button type="button" className="arena-icon-btn" aria-label="Dismiss score reveal" onClick={onDismiss}>
          <X size={13} />
        </button>
      </div>
    </div>
  )
}

function NodeDetailPanel({ panelRef, node, labels, onClose }) {
  const color = tint(node)
  const duration = formatDuration(node.time)

  return (
    <aside
      ref={panelRef}
      className="arena-detail-panel"
      aria-label={`${node.name} details`}
      style={{ '--tone': color }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="arena-detail-role">{node.role || 'Pipeline Node'}</span>
          <h3 className="text-sm font-semibold text-white truncate">{node.name}</h3>
        </div>
        <button
          type="button"
          className="arena-icon-btn"
          aria-label="Close detail panel"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        <span className="arena-detail-badge" data-state={node.state}>
          {labels[node.state] || node.state}
        </span>
        {node.provider && <span className="arena-detail-meta">{node.provider}</span>}
        {duration && <span className="arena-detail-meta">{duration}</span>}
        {node.score != null && (
          <span className="arena-detail-meta">
            Score {Number(node.score).toFixed(1)}
            {node.revisedScore != null ? ` → ${Number(node.revisedScore).toFixed(1)}` : ''}/10
          </span>
        )}
        {node.disagreement != null && (
          <span className="arena-detail-meta">Disagreement {node.disagreement}/100</span>
        )}
        {node.overallScore != null && (
          <span className="arena-detail-meta">
            Verdict {Number(node.overallScore).toFixed(2)}/10 · {node.verdict}
          </span>
        )}
      </div>

      <p className="text-xs text-slate-300 leading-relaxed mt-3">{node.detail}</p>

      {node.recommendation && (
        <div className="mt-3 pt-2.5 border-t border-white/10">
          <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Recommendation</p>
          <p className="text-xs text-slate-200 mt-1 leading-relaxed">{node.recommendation}</p>
        </div>
      )}

      {node.strengths?.length > 0 && (
        <div className="mt-2.5">
          <p className="text-[10px] uppercase tracking-wider text-emerald-300/90 font-semibold">Strengths</p>
          <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
            {node.strengths.slice(0, 2).map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {node.concerns?.length > 0 && (
        <div className="mt-2.5">
          <p className="text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold">Concerns</p>
          <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
            {node.concerns.slice(0, 2).map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {node.keyStrengths?.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-white/10">
          <p className="text-[10px] uppercase tracking-wider text-emerald-300/90 font-semibold">Key Strengths</p>
          <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
            {node.keyStrengths.slice(0, 2).map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {node.criticalRisks?.length > 0 && (
        <div className="mt-2">
          <p className="text-[10px] uppercase tracking-wider text-rose-300/90 font-semibold">Critical Risks</p>
          <ul className="mt-1 space-y-1 text-[11px] text-slate-300">
            {node.criticalRisks.slice(0, 2).map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  )
}

export default function AgentArena({ nodes, selected, toggle, labels, onFailure, onPlayDemo }) {
  const container = useRef(null)
  const hudRef = useRef(null)
  const detailPanelRef = useRef(null)
  const anchorRefs = useRef([])
  const labelSlotRefs = useRef([])
  const invalidateRef = useRef(null)

  const reducedMotion = useReducedMotionPreference()
  const [visible, setVisible] = useState(false)
  const [hoveredName, setHoveredName] = useState('')
  const [resetNonce, setResetNonce] = useState(0)
  const [hasOrbited, setHasOrbited] = useState(false)
  const [showReveal, setShowReveal] = useState(false)
  const [judgeRevealAt, setJudgeRevealAt] = useState(0)
  const [introActive, setIntroActive] = useState(() => !reducedMotion)
  const [qualityMode, setQualityMode] = useState('high')
  const [manualQuality, setManualQuality] = useState(false)
  const [autoDowngraded, setAutoDowngraded] = useState(false)
  const [measuredFps, setMeasuredFps] = useState(null)

  const orbitRef = useRef({ yaw: 0, pitch: 0 })
  const parallaxRef = useRef({ x: 0, y: 0 })
  const isDraggingRef = useRef(false)
  const gestureRef = useRef(null)

  const judgeNode = nodes[nodes.length - 1]
  const prevJudgeStateRef = useRef(judgeNode?.state)

  useEffect(() => {
    document.body.style.cursor = hoveredName ? 'pointer' : ''
    return () => {
      document.body.style.cursor = ''
    }
  }, [hoveredName])

  useEffect(() => {
    if (reducedMotion) setIntroActive(false)
  }, [reducedMotion])

  useEffect(() => {
    const prev = prevJudgeStateRef.current
    const curr = judgeNode?.state
    prevJudgeStateRef.current = curr
    if (curr === 'done' && prev !== 'done' && judgeNode?.overallScore != null) {
      setShowReveal(true)
      setJudgeRevealAt(performance.now())
      invalidateRef.current?.()
      const timer = setTimeout(() => setShowReveal(false), 5000)
      return () => clearTimeout(timer)
    }
    if (curr !== 'done') {
      setShowReveal(false)
    }
  }, [judgeNode?.state, judgeNode?.overallScore])

  useEffect(() => {
    let inView = false
    const update = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    if (container.current) observer.observe(container.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  // Ensure label projection re-evaluates right after detail panel, node telemetry, or quality changes commit to DOM
  useEffect(() => {
    const id = requestAnimationFrame(() => invalidateRef.current?.())
    return () => cancelAnimationFrame(id)
  }, [qualityMode, selected, showReveal, nodes])

  const handleSkipIntro = useCallback(() => {
    setIntroActive(false)
    setResetNonce((n) => n + 1)
    invalidateRef.current?.()
  }, [])

  const handleAutoDowngrade = useCallback(() => {
    setQualityMode('low')
    setAutoDowngraded(true)
  }, [])

  const handleToggleQuality = useCallback(() => {
    setManualQuality(true)
    setAutoDowngraded(false)
    setQualityMode((prev) => (prev === 'high' ? 'low' : 'high'))
  }, [])

  const handleResetView = useCallback(() => {
    setIntroActive(false)
    orbitRef.current = { yaw: 0, pitch: 0 }
    parallaxRef.current = { x: 0, y: 0 }
    setHasOrbited(false)
    setResetNonce((n) => n + 1)
    if (selected) toggle(selected)
    invalidateRef.current?.()
  }, [selected, toggle])

  const handleSelectNode = useCallback(
    (name) => {
      setIntroActive(false)
      toggle(name)
      invalidateRef.current?.()
    },
    [toggle]
  )

  const handlePointerDown = (e) => {
    if (e.target.closest('button, .arena-detail-panel, .arena-score-reveal, .arena-hud')) return
    setIntroActive(false)
    gestureRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      pointerType: e.pointerType,
      decided: e.pointerType !== 'touch',
      active: e.pointerType !== 'touch',
      cancelled: false,
    }
    if (e.pointerType !== 'touch') {
      isDraggingRef.current = true
    }
  }

  const handlePointerMove = (e) => {
    const rect = container.current?.getBoundingClientRect()
    if (rect && e.pointerType !== 'touch') {
      parallaxRef.current = {
        x: MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
        y: MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1),
      }
      invalidateRef.current?.()
    }

    const g = gestureRef.current
    if (!g || g.id !== e.pointerId || g.cancelled) return

    if (!g.decided) {
      const totalDx = Math.abs(e.clientX - g.startX)
      const totalDy = Math.abs(e.clientY - g.startY)
      if (totalDy > 8 && totalDy >= totalDx) {
        g.cancelled = true
        return
      }
      if (totalDx > 10 && totalDx > totalDy * 1.3) {
        g.decided = true
        g.active = true
        isDraggingRef.current = true
      } else {
        return
      }
    }

    if (!g.active) return
    const dx = e.clientX - g.lastX
    const dy = e.clientY - g.lastY
    g.lastX = e.clientX
    g.lastY = e.clientY

    orbitRef.current.yaw = MathUtils.clamp(orbitRef.current.yaw - dx * 0.005, -0.46, 0.46)
    if (g.pointerType !== 'touch') {
      orbitRef.current.pitch = MathUtils.clamp(orbitRef.current.pitch + dy * 0.0035, -0.14, 0.28)
    }
    setHasOrbited(true)
    invalidateRef.current?.()
  }

  const endGesture = () => {
    gestureRef.current = null
    isDraggingRef.current = false
  }

  const handlePointerLeave = () => {
    endGesture()
    parallaxRef.current = { x: 0, y: 0 }
    invalidateRef.current?.()
  }

  const selectedNode = useMemo(() => nodes.find((n) => n.name === selected) || null, [nodes, selected])
  const revealActive = Boolean(showReveal && judgeNode?.state === 'done' && judgeNode?.overallScore != null)
  const mode = introActive || nodes.some((n) => n.state === 'live') ? 'always' : 'demand'

  return (
    <div
      ref={container}
      className="agent-arena"
      data-quality={qualityMode}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onPointerLeave={handlePointerLeave}
    >
      <Canvas
        camera={{
          position: reducedMotion
            ? [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z]
            : [INTRO_START_POS.x, INTRO_START_POS.y, INTRO_START_POS.z],
          fov: 44,
          near: 0.1,
          far: 60,
        }}
        dpr={qualityMode === 'high' ? [1, 1.5] : 1}
        frameloop={visible ? mode : 'never'}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ invalidate }) => {
          invalidateRef.current = invalidate
        }}
      >
        <Network
          nodes={nodes}
          selected={selected}
          hoveredName={hoveredName}
          onHover={setHoveredName}
          onSelect={handleSelectNode}
          onFailure={onFailure}
          orbitRef={orbitRef}
          parallaxRef={parallaxRef}
          isDraggingRef={isDraggingRef}
          resetNonce={resetNonce}
          judgeRevealAt={judgeRevealAt}
          reducedMotion={reducedMotion}
          qualityMode={qualityMode}
          manualQuality={manualQuality}
          onAutoDowngrade={handleAutoDowngrade}
          onFpsSample={setMeasuredFps}
          visible={visible}
          introActive={introActive}
          onIntroComplete={() => setIntroActive(false)}
          containerRef={container}
          hudRef={hudRef}
          detailPanelRef={detailPanelRef}
          anchorRefs={anchorRefs}
          labelSlotRefs={labelSlotRefs}
          revealActive={revealActive}
        />
      </Canvas>

      {/* Same-root 3D-projected node labels (avoids nested createRoot unmount race under React 19 StrictMode) */}
      <div className="arena-labels-layer" aria-label="Pipeline nodes">
        {nodes.map((node, i) => {
          const color = tint(node)
          const duration = formatDuration(node.time)
          const scoreBadge = getScoreBadge(node, i === nodes.length - 1)
          return (
            <div
              key={node.name}
              ref={(el) => {
                labelSlotRefs.current[i] = el
              }}
              className="arena-label-slot"
            >
              <button
                type="button"
                className="arena-node"
                style={{ '--tone': color }}
                data-state={node.state}
                data-hovered={hoveredName === node.name || undefined}
                aria-pressed={selected === node.name}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerEnter={() => setHoveredName(node.name)}
                onPointerLeave={() => setHoveredName('')}
                onClick={() => handleSelectNode(node.name)}
              >
                <strong>{node.name}</strong>
                <small>
                  {labels[node.state] || node.state}
                  {scoreBadge ? ` · ${scoreBadge}` : ''}
                  {duration ? ` · ${duration}` : ''}
                </small>
              </button>
            </div>
          )
        })}
      </div>

      {/* Structured flex overlay so HUD, detail panel, score chip, and Reset view never overlap */}
      <div className="arena-overlay">
        <div ref={hudRef} className="arena-hud" onPointerDown={(e) => e.stopPropagation()}>
          <div className="arena-hud-group">
            {!selectedNode && !introActive && (
              <span className="arena-hud-hint">Drag to rotate · Click node to inspect</span>
            )}
            {judgeNode?.state === 'done' && judgeNode?.overallScore != null && !revealActive && (
              <button
                type="button"
                className="arena-verdict-chip"
                style={{ '--verdict-tone': VERDICT_TONE[judgeNode.verdict] || COLORS.done }}
                onClick={() => {
                  if (selected !== judgeNode.name) handleSelectNode(judgeNode.name)
                }}
              >
                <strong>{Number(judgeNode.overallScore).toFixed(2)}/10</strong>
                <span>{judgeNode.verdict}</span>
              </button>
            )}
            {measuredFps != null && (
              <span className="arena-fps-pill" data-fps={measuredFps} title="Measured continuous frame rate">
                {measuredFps} FPS
              </span>
            )}
          </div>

          <div className="arena-hud-group arena-hud-actions">
            {introActive && (
              <button type="button" className="arena-skip-btn" onClick={handleSkipIntro}>
                <FastForward size={12} />
                Skip intro
              </button>
            )}
            {onPlayDemo && (
              <button type="button" className="arena-demo-btn" onClick={onPlayDemo}>
                <Play size={11} />
                Play demo
              </button>
            )}
            <button
              type="button"
              className="arena-quality-btn"
              data-quality={qualityMode}
              aria-pressed={qualityMode === 'high'}
              title={
                autoDowngraded
                  ? 'Switched to Low quality automatically due to low FPS — click to override'
                  : 'Toggle High/Low 3D rendering quality (bloom & floor reflection)'
              }
              onClick={handleToggleQuality}
            >
              Quality: {qualityMode === 'high' ? 'High' : autoDowngraded ? 'Low (Auto)' : 'Low'}
            </button>
            <button
              type="button"
              className="arena-reset-btn"
              data-active={hasOrbited || Boolean(selected) || undefined}
              onClick={handleResetView}
            >
              <RotateCcw size={12} />
              Reset view
            </button>
          </div>
        </div>

        <div className="arena-middle">
          {selectedNode && (
            <NodeDetailPanel
              panelRef={detailPanelRef}
              node={selectedNode}
              labels={labels}
              onClose={() => toggle(selectedNode.name)}
            />
          )}
        </div>

        <div className="arena-bottom">
          {revealActive && (
            <ScoreRevealCard
              judgeNode={judgeNode}
              reducedMotion={reducedMotion}
              onInspectJudge={() => {
                setShowReveal(false)
                if (selected !== judgeNode.name) handleSelectNode(judgeNode.name)
              }}
              onDismiss={() => setShowReveal(false)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
