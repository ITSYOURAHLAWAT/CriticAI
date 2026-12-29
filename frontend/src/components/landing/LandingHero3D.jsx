import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Grid, Line } from '@react-three/drei'
import { AdditiveBlending, Color, CubicBezierCurve3, MathUtils, Vector3 } from 'three'

const HERO_NODES = [
  { pos: [-2.7, 0.35, 1.35], color: '#a78bfa', size: 0.34, label: 'Critics' },
  { pos: [0, 0.52, 1.85], color: '#35eaff', color2: '#67e8f9', size: 0.4, label: 'Consensus' },
  { pos: [2.7, 0.35, 1.35], color: '#43f3bd', size: 0.34, label: 'Rebuttal' },
  { pos: [0, 0.72, -0.85], color: '#38bdf8', size: 0.46, label: 'Scorecard' },
  { pos: [0, 1.08, -3.15], color: '#fbbf24', size: 0.52, label: 'Judge' },
]

const HERO_LINKS = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 3],
  [2, 3],
  [3, 4],
]

function HeroParticles() {
  const ref = useRef(null)
  const { positions, colors } = useMemo(() => {
    const count = 85
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const palette = [new Color('#38bdf8'), new Color('#a78bfa'), new Color('#43f3bd')]
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 19.31) * 43758.5453
      const s2 = Math.sin(i * 73.17) * 43758.5453
      const s3 = Math.sin(i * 41.93) * 43758.5453
      pos[i * 3] = ((s1 - Math.floor(s1)) - 0.5) * 14
      pos[i * 3 + 1] = 0.2 + (s2 - Math.floor(s2)) * 3.8
      pos[i * 3 + 2] = 3.2 - (s3 - Math.floor(s3)) * 9.5
      const c = palette[i % palette.length]
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    return { positions: pos, colors: col }
  }, [])

  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.12) * 0.08
  })

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.08}
        sizeAttenuation
        transparent
        opacity={0.55}
        vertexColors
        blending={AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

function HeroCurve({ a, b, color }) {
  const sparkRef = useRef(null)
  const curve = useMemo(() => {
    const start = new Vector3(...a)
    const end = new Vector3(...b)
    const mid = start.clone().lerp(end, 0.5)
    mid.y += 0.45
    return new CubicBezierCurve3(start, start.clone().lerp(mid, 0.6), mid.clone().lerp(end, 0.4), end)
  }, [a, b])

  const points = useMemo(() => curve.getPoints(28), [curve])

  useFrame(({ clock }) => {
    if (!sparkRef.current) return
    curve.getPoint((clock.elapsedTime * 0.35) % 1, sparkRef.current.position)
  })

  return (
    <>
      <Line points={points} color={color} transparent opacity={0.46} lineWidth={1.6} />
      <mesh ref={sparkRef}>
        <sphereGeometry args={[0.055, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </>
  )
}

function HeroRig({ pointerRef, containerRef, labelRefs }) {
  const { camera, size } = useThree()
  const target = useMemo(() => new Vector3(0, 0.35, -0.5), [])
  const worldVec = useRef(new Vector3())
  const projVec = useRef(new Vector3())

  useFrame((_, delta) => {
    const px = pointerRef.current.x * 0.7
    const py = -pointerRef.current.y * 0.35
    const desiredX = px
    const desiredY = 2.95 + py
    const alpha = 1 - Math.exp(-4.5 * Math.min(delta, 0.1))
    camera.position.x = MathUtils.lerp(camera.position.x, desiredX, alpha)
    camera.position.y = MathUtils.lerp(camera.position.y, desiredY, alpha)
    camera.lookAt(target)
    camera.updateMatrixWorld()

    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || size.width <= 0 || size.height <= 0) return

    HERO_NODES.forEach((node, idx) => {
      const el = labelRefs.current[idx]
      if (!el) return
      worldVec.current.set(node.pos[0], node.pos[1] - 0.56, node.pos[2])
      projVec.current.copy(worldVec.current).project(camera)
      if (projVec.current.z > 1) {
        el.style.opacity = '0'
        return
      }
      const x = MathUtils.clamp((projVec.current.x * 0.5 + 0.5) * size.width, 54, size.width - 54)
      const y = MathUtils.clamp((-projVec.current.y * 0.5 + 0.5) * size.height, 24, size.height - 46)
      el.style.opacity = '1'
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
    })
  })

  return null
}

function HeroStage({ pointerRef, containerRef, labelRefs, onFailure }) {
  const canvas = useThree((s) => s.gl.domElement)
  const meshRefs = useRef([])

  useEffect(() => {
    const onLoss = () => {
      if (canvas.isConnected) onFailure?.()
    }
    canvas.addEventListener('webglcontextlost', onLoss)
    return () => canvas.removeEventListener('webglcontextlost', onLoss)
  }, [canvas, onFailure])

  useFrame(({ clock }) => {
    HERO_NODES.forEach((node, idx) => {
      const mesh = meshRefs.current[idx]
      if (!mesh) return
      mesh.rotation.y = clock.elapsedTime * (0.35 + idx * 0.08)
      mesh.position.y = node.pos[1] + Math.sin(clock.elapsedTime * 1.4 + idx) * 0.09
    })
  })

  return (
    <>
      <color attach="background" args={['#060917']} />
      <fog attach="fog" args={['#060917', 7.5, 19]} />
      <ambientLight intensity={0.65} />
      <directionalLight position={[4, 7, 4]} intensity={2.2} color="#e2e8ff" />
      <directionalLight position={[-4, 3, 2]} intensity={1.5} color="#8b5cf6" />

      <HeroParticles />

      <Grid
        position={[0, -0.35, -0.8]}
        args={[26, 26]}
        cellSize={0.85}
        cellThickness={0.55}
        cellColor="#2c3a75"
        sectionSize={3.4}
        sectionThickness={1}
        sectionColor="#6366f1"
        fadeDistance={16}
        fadeStrength={2.2}
      />

      {HERO_LINKS.map(([i, j]) => (
        <HeroCurve
          key={`${i}-${j}`}
          a={HERO_NODES[i].pos}
          b={HERO_NODES[j].pos}
          color={HERO_NODES[j].color}
        />
      ))}

      {HERO_NODES.map((node, idx) => (
        <group key={node.label}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[node.pos[0], -0.33, node.pos[2]]}>
            <ringGeometry args={[0.42, 0.46, 36]} />
            <meshBasicMaterial color={node.color} transparent opacity={0.55} />
          </mesh>
          <mesh
            ref={(el) => {
              meshRefs.current[idx] = el
            }}
            position={node.pos}
            rotation={[0.35, 0.5, 0.12]}
          >
            {idx === 4 ? (
              <octahedronGeometry args={[node.size, 0]} />
            ) : idx === 3 ? (
              <boxGeometry args={[node.size * 1.15, node.size * 1.15, node.size * 1.15]} />
            ) : (
              <icosahedronGeometry args={[node.size, 0]} />
            )}
            <meshStandardMaterial
              color={node.color}
              emissive={node.color}
              emissiveIntensity={0.62}
              metalness={0.35}
              roughness={0.22}
              flatShading
            />
          </mesh>
        </group>
      ))}

      <HeroRig pointerRef={pointerRef} containerRef={containerRef} labelRefs={labelRefs} />
    </>
  )
}

export default function LandingHero3D({ onFailure }) {
  const containerRef = useRef(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const labelRefs = useRef([])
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

  const onPointerMove = (e) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || e.pointerType === 'touch') return
    pointerRef.current = {
      x: MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      y: MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1),
    }
  }

  return (
    <div
      ref={containerRef}
      className="landing-hero-canvas"
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        pointerRef.current = { x: 0, y: 0 }
      }}
    >
      <Canvas
        camera={{ position: [0, 2.95, 6.9], fov: 42, near: 0.1, far: 45 }}
        dpr={[1, 1.5]}
        frameloop={visible ? 'always' : 'never'}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <HeroStage
          pointerRef={pointerRef}
          containerRef={containerRef}
          labelRefs={labelRefs}
          onFailure={onFailure}
        />
      </Canvas>
      <div className="hero-3d-labels" aria-hidden="true">
        {HERO_NODES.map((node, idx) => (
          <div
            key={node.label}
            ref={(el) => {
              labelRefs.current[idx] = el
            }}
            className="hero-3d-pill"
            style={{ '--pill-tone': node.color }}
          >
            {node.label}
          </div>
        ))}
      </div>
    </div>
  )
}
