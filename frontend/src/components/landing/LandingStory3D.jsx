import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Line } from '@react-three/drei'
import { CubicBezierCurve3, MathUtils, Vector3 } from 'three'

// 6 pipeline nodes laid out in 3D depth so the camera flies through them on scroll
const PIPELINE_NODES = [
  { id: 'critic_1', name: 'VC Investor', pos: [-2.4, 0.55, 3.0], color: '#a78bfa', chapter: 0 },
  { id: 'critic_2', name: 'Market Analyst', pos: [0, 0.65, 3.6], color: '#38bdf8', chapter: 0 },
  { id: 'critic_3', name: 'Growth Hacker', pos: [2.4, 0.55, 3.0], color: '#34d399', chapter: 0 },
  { id: 'consensus', name: 'Consensus Check', pos: [0, 0.72, 0.2], color: '#35eaff', chapter: 1 },
  { id: 'cross', name: 'Cross-Debate', pos: [0, 0.92, -2.9], color: '#fbbf24', chapter: 2 },
  { id: 'judge', name: 'Judge Verdict', pos: [0, 1.25, -6.1], color: '#43f3bd', chapter: 3 },
]

// Camera waypoints keyed to scroll progress [0..1]
const STORY_WAYPOINTS = [
  { t: 0.0, pos: new Vector3(-1.4, 2.55, 6.8), look: new Vector3(0, 0.58, 2.9) },
  { t: 0.24, pos: new Vector3(1.65, 2.35, 3.25), look: new Vector3(0, 0.68, 0.2) },
  { t: 0.5, pos: new Vector3(-1.85, 2.5, 0.1), look: new Vector3(0, 0.9, -2.9) },
  { t: 0.76, pos: new Vector3(1.5, 2.8, -2.8), look: new Vector3(0, 1.22, -6.1) },
  { t: 1.0, pos: new Vector3(0, 4.4, 7.6), look: new Vector3(0, 0.55, -1.6) },
]

function sampleWaypoints(progress, outPos, outLook) {
  const p = MathUtils.clamp(progress, 0, 1)
  for (let i = 0; i < STORY_WAYPOINTS.length - 1; i++) {
    const a = STORY_WAYPOINTS[i]
    const b = STORY_WAYPOINTS[i + 1]
    if (p >= a.t && p <= b.t) {
      const local = (p - a.t) / Math.max(0.0001, b.t - a.t)
      const smooth = local * local * (3 - 2 * local)
      outPos.lerpVectors(a.pos, b.pos, smooth)
      outLook.lerpVectors(a.look, b.look, smooth)
      return
    }
  }
  const last = STORY_WAYPOINTS[STORY_WAYPOINTS.length - 1]
  outPos.copy(last.pos)
  outLook.copy(last.look)
}

function StoryLink({ start, end, active, color }) {
  const curve = useMemo(() => {
    const s = new Vector3(...start)
    const e = new Vector3(...end)
    const mid = s.clone().lerp(e, 0.5)
    mid.y += 0.32
    return new CubicBezierCurve3(s, s.clone().lerp(mid, 0.55), mid.clone().lerp(e, 0.45), e)
  }, [start, end])

  const pts = useMemo(() => curve.getPoints(28), [curve])
  return (
    <Line
      points={pts}
      color={active ? color : '#334155'}
      transparent
      opacity={active ? 0.85 : 0.3}
      lineWidth={active ? 2 : 1.2}
    />
  )
}

function StoryScene({ progressRef, activeChapter, labelRefs, containerRef, onFailure }) {
  const { camera, size, gl, invalidate } = useThree()
  const canvas = gl.domElement
  const targetPos = useRef(new Vector3())
  const targetLook = useRef(new Vector3())
  const currentLook = useRef(new Vector3(0, 0.58, 2.9))
  const projVec = useRef(new Vector3())
  const camDir = useRef(new Vector3())
  const nodeVec = useRef(new Vector3())
  const meshRefs = useRef([])

  useEffect(() => {
    const onLoss = () => {
      if (canvas.isConnected) onFailure?.()
    }
    canvas.addEventListener('webglcontextlost', onLoss)
    return () => canvas.removeEventListener('webglcontextlost', onLoss)
  }, [canvas, onFailure])

  useEffect(() => {
    invalidate()
  }, [activeChapter, invalidate])

  useFrame((_, delta) => {
    sampleWaypoints(progressRef.current, targetPos.current, targetLook.current)
    const alpha = 1 - Math.exp(-7 * Math.min(delta, 0.1))
    camera.position.lerp(targetPos.current, alpha)
    currentLook.current.lerp(targetLook.current, alpha)
    camera.lookAt(currentLook.current)
    camera.updateMatrixWorld()

    if (
      camera.position.distanceTo(targetPos.current) > 0.01 ||
      currentLook.current.distanceTo(targetLook.current) > 0.01
    ) {
      invalidate()
    }

    // Subtle rotation on active stage node
    PIPELINE_NODES.forEach((node, i) => {
      const m = meshRefs.current[i]
      if (!m) return
      const lit = activeChapter >= node.chapter
      const targetScale = node.chapter === activeChapter || activeChapter === 4 ? 1.15 : lit ? 1 : 0.85
      m.scale.setScalar(MathUtils.lerp(m.scale.x, targetScale, alpha))
      m.rotation.y += delta * (node.chapter === activeChapter ? 1.1 : 0.25)
    })

    // Project 3D label positions cleanly in same React root
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || size.width <= 0 || size.height <= 0) return
    camera.getWorldDirection(camDir.current)

    PIPELINE_NODES.forEach((node, i) => {
      const el = labelRefs.current[i]
      if (!el) return
      nodeVec.current.set(node.pos[0], node.pos[1] - 0.56, node.pos[2])
      const forward = nodeVec.current.clone().sub(camera.position).dot(camDir.current)
      if (forward <= 0.35) {
        el.style.opacity = '0'
        return
      }
      projVec.current.copy(nodeVec.current).project(camera)
      if (projVec.current.z > 1) {
        el.style.opacity = '0'
        return
      }
      const x = MathUtils.clamp((projVec.current.x * 0.5 + 0.5) * size.width, 64, size.width - 64)
      const y = MathUtils.clamp((-projVec.current.y * 0.5 + 0.5) * size.height, 28, size.height - 24)
      el.style.opacity = activeChapter >= node.chapter || activeChapter === 4 ? '1' : '0.45'
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
    })
  })

  const links = [
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 4],
    [4, 5],
  ]

  return (
    <>
      <color attach="background" args={['#060917']} />
      <fog attach="fog" args={['#060917', 8, 20]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 8, 5]} intensity={2.2} color="#e2e8ff" />
      <directionalLight position={[-4, 3, 2]} intensity={1.6} color="#8b5cf6" />

      <Grid
        position={[0, -0.35, -1.5]}
        args={[30, 30]}
        cellSize={0.9}
        cellThickness={0.55}
        cellColor="#2c3a75"
        sectionSize={3.6}
        sectionThickness={1}
        sectionColor="#6366f1"
        fadeDistance={18}
        fadeStrength={2.2}
      />

      {links.map(([a, b]) => {
        const target = PIPELINE_NODES[b]
        return (
          <StoryLink
            key={`${a}-${b}`}
            start={PIPELINE_NODES[a].pos}
            end={target.pos}
            active={activeChapter >= target.chapter || activeChapter === 4}
            color={target.color}
          />
        )
      })}

      {PIPELINE_NODES.map((node, i) => {
        const isCurrent = node.chapter === activeChapter || activeChapter === 4
        const isReached = activeChapter >= node.chapter
        return (
          <group key={node.id} position={node.pos}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -node.pos[1] - 0.33, 0]}>
              <ringGeometry args={[0.42, 0.48, 36]} />
              <meshBasicMaterial
                color={isReached ? node.color : '#475569'}
                transparent
                opacity={isCurrent ? 0.85 : isReached ? 0.48 : 0.22}
              />
            </mesh>
            <mesh
              ref={(el) => {
                meshRefs.current[i] = el
              }}
              rotation={[0.35, 0.55, 0.12]}
            >
              {i < 3 ? (
                <icosahedronGeometry args={[0.36, 0]} />
              ) : i === 3 ? (
                <boxGeometry args={[0.48, 0.48, 0.48]} />
              ) : i === 4 ? (
                <torusKnotGeometry args={[0.24, 0.08, 48, 8]} />
              ) : (
                <octahedronGeometry args={[0.46, 0]} />
              )}
              <meshStandardMaterial
                color={isReached ? node.color : '#475569'}
                emissive={isReached ? node.color : '#1e293b'}
                emissiveIntensity={isCurrent ? 1.1 : isReached ? 0.45 : 0.1}
                metalness={0.35}
                roughness={0.22}
                flatShading
              />
            </mesh>
          </group>
        )
      })}
    </>
  )
}

export default function LandingStory3D({ progressRef, activeChapter, onFailure }) {
  const containerRef = useRef(null)
  const labelRefs = useRef([])
  const invalidateRef = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let inView = false
    const update = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    if (containerRef.current) observer.observe(containerRef.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  // Trigger render on scroll updates without continuous GPU drain when idle
  useEffect(() => {
    const onScroll = () => invalidateRef.current?.()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    invalidateRef.current?.()
  }, [activeChapter])

  return (
    <div ref={containerRef} className="story-3d-frame">
      <Canvas
        camera={{ position: [-1.4, 2.55, 6.8], fov: 44, near: 0.1, far: 50 }}
        dpr={[1, 1.5]}
        frameloop={visible ? 'demand' : 'never'}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ invalidate }) => {
          invalidateRef.current = invalidate
        }}
      >
        <StoryScene
          progressRef={progressRef}
          activeChapter={activeChapter}
          labelRefs={labelRefs}
          containerRef={containerRef}
          onFailure={onFailure}
        />
      </Canvas>

      <div className="story-3d-labels" aria-hidden="true">
        {PIPELINE_NODES.map((node, i) => (
          <div
            key={node.id}
            ref={(el) => {
              labelRefs.current[i] = el
            }}
            className="story-3d-pill"
            style={{ '--pill-tone': node.color }}
          >
            {node.name}
          </div>
        ))}
      </div>
    </div>
  )
}
