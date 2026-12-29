import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { CubicBezierCurve3, Vector3 } from 'three'
import './AgentArena.css'

const layout = [[13, 12], [13, 45], [13, 78], [39, 45], [63, 45], [87, 45]]
const colors = { idle: '#908aba', live: '#35eaff', done: '#43f3bd', skipped: '#79839d', error: '#ff526e' }
const tint = node => node.alert ? colors.error : colors[node.state]

function Link({ start, end, source, target, bypass }) {
  const spark = useRef()
  const curve = useMemo(() => {
    const mid = (start.x + end.x) / 2
    if (bypass) return new CubicBezierCurve3(start, start.clone().add(new Vector3(90, 110, 0)),
      end.clone().add(new Vector3(-90, 110, 0)), end)
    return new CubicBezierCurve3(start, new Vector3(mid, start.y, -8),
      new Vector3(mid, end.y, -8), end)
  }, [start, end, bypass])
  const points = useMemo(() => curve.getPoints(40), [curve])
  const live = source.state === 'live' || target.state === 'live'
  const color = live ? tint(target.state === 'live' ? target : source) : tint(target)
  useFrame(({ clock }) => {
    if (!spark.current) return
    spark.current.children.forEach((obj, i) => {
      curve.getPoint((clock.elapsedTime * .52 + i / 3) % 1, obj.position)
    })
  })
  return <>
    <Line points={points} color={color} transparent opacity={live ? .85 : .42}
      lineWidth={1.6} dashed={target.state === 'skipped'} dashSize={5} gapSize={5}/>
    {live && <group ref={spark}>{[0, 1, 2].map(i =>
      <mesh key={i}><sphereGeometry args={[3, 8, 6]}/><meshBasicMaterial color={color}/></mesh>)}</group>}
  </>
}

function Beacon({ position, node, index, selected }) {
  const gem = useRef()
  const color = tint(node)
  useFrame(({ clock }) => {
    if (node.state !== 'live') return
    gem.current.rotation.y = clock.elapsedTime * 1.6
    gem.current.scale.setScalar(1 + .14 * Math.sin(clock.elapsedTime * 5))
  })
  return <group position={position}>
    <group rotation={[1.22, 0, 0]} position={[0, -16, 0]}>
      <mesh><circleGeometry args={[28, 48]}/><meshBasicMaterial color="#171733"/></mesh>
      <mesh><torusGeometry args={[28, selected ? 2 : 1, 6, 48]}/><meshBasicMaterial color={color}/></mesh>
      <mesh position={[0, 0, -5]}><ringGeometry args={[33, 34, 48]}/>
        <meshBasicMaterial color={color} transparent opacity={.45}/></mesh>
    </group>
    <mesh ref={gem} rotation={[.38, .6, .15]} position={[0, 1, 8]}>
      {index < 3 ? <icosahedronGeometry args={[19]}/> : index === 3 ? <boxGeometry args={[25,25,25]}/> :
        index === 4 ? <torusKnotGeometry args={[13, 4, 64, 8]}/> : <octahedronGeometry args={[23]}/>}
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? .55 : .16}
        metalness={.35} roughness={.25} flatShading/>
    </mesh>
  </group>
}

function Network({ nodes, selected, onFailure }) {
  const canvas = useThree(s => s.gl.domElement)
  useEffect(() => {
    // Fiber also releases the context after the 2D toggle removes the canvas.
    const handleLoss = () => { if (canvas.isConnected) onFailure() }
    canvas.addEventListener('webglcontextlost', handleLoss)
    return () => canvas.removeEventListener('webglcontextlost', handleLoss)
  }, [canvas, onFailure])
  const { width, height } = useThree(s => s.size)
  const points = useMemo(() => layout.map(([x,y]) =>
    new Vector3((x / 100 - .5) * width, (.5 - y / 100) * height, 0)), [width, height])
  const skipped = nodes[4].state === 'skipped'
  const links = [[0,3], [1,3], [2,3], ...(skipped ? [[3,5]] : [[3,4], [4,5]])]
  return <>
    <ambientLight intensity={.7}/>
    <directionalLight position={[4, 8, 5]} intensity={3}/>
    <directionalLight position={[-4, 2, 2]} color="#b399ff" intensity={2}/>
    {links.map(([a,b]) => <Link key={a} start={points[a]} end={points[b]} source={nodes[a]}
      target={nodes[b]} bypass={skipped && b === 5}/>)}
    {nodes.map((node, i) => <Beacon key={node.name} position={points[i]} node={node} index={i}
      selected={selected === node.name}/>)}
  </>
}

export default function AgentArena({ nodes, selected, toggle, labels, onFailure }) {
  const container = useRef(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    let inView = false
    const update = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      update()
    })
    observer.observe(container.current)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const mode = nodes.some(n => n.state === 'live') ? 'always' : 'demand'
  return <div ref={container} className="agent-arena">
    <Canvas orthographic camera={{ position: [0, 0, 500], zoom: 1 }} dpr={[1, 1.5]}
      frameloop={visible ? mode : 'never'}>
      <Network nodes={nodes} selected={selected} onFailure={onFailure}/>
    </Canvas>
    {nodes.map((node, i) => <button key={node.name} type="button" className="arena-node"
      style={{ left: layout[i][0] + '%', top: layout[i][1] + '%', '--tone': tint(node) }}
      data-state={node.state} aria-pressed={selected === node.name} onClick={() => toggle(node.name)}>
      <strong>{node.name}</strong>
      <small>{labels[node.state]}{node.time != null && ' · ' + (node.time / 1000).toFixed(2) + 's'}</small>
    </button>)}
  </div>
}
