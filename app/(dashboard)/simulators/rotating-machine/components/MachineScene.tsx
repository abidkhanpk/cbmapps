'use client'

import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

import { useSimulatorStore } from '../hooks/useSimulatorStore'
import { responseProfileFor } from '../lib/response'
import type { MeasurementLocation, MotionDescriptor, Sensor, SourceZone } from '../types'

interface MachineSceneProps {
  motion?: MotionDescriptor
  exaggeration: number
  slowmo: number
}

interface MeasurementPoint {
  location: MeasurementLocation
  label: string
  position: [number, number, number]
}

// Measurement points laid out along the motor–coupling–pump train.
const MEASUREMENT_POINTS: MeasurementPoint[] = [
  { location: 'MOTOR_NDE', label: 'Motor NDE', position: [-4.0, 1.65, 0] },
  { location: 'MOTOR_DE', label: 'Motor DE', position: [-1.25, 1.65, 0] },
  { location: 'COUPLING', label: 'Coupling', position: [0, 1.55, 0] },
  { location: 'PUMP_DE', label: 'Pump DE', position: [1.4, 1.6, 0] },
  { location: 'PUMP_NDE', label: 'Pump NDE', position: [3.3, 1.55, 0] },
  { location: 'BASE', label: 'Base', position: [-0.2, 0.4, 1.55] },
]

const SOURCE_POSITIONS: Record<SourceZone, [number, number, number]> = {
  motor_rotor: [-2.6, 0.95, 0],
  motor_nde_bearing: [-4.0, 0.95, 0],
  motor_de_bearing: [-1.25, 0.95, 0],
  coupling: [0, 0.98, 0],
  pump_de_bearing: [1.4, 0.98, 0],
  pump_impeller: [2.6, 0.98, 0],
  structure: [0, 0.18, 0],
}

function axisColor(axis: Sensor['axis']): string {
  return axis === 'Z' ? '#38bdf8' : axis === 'Y' ? '#34d399' : '#fb923c'
}

export function MachineScene({ motion, exaggeration, slowmo }: MachineSceneProps) {
  const activeLocation = useSimulatorStore(state => {
    const active = state.sensors.find(sensor => sensor.id === state.activeSensorId)
    return active?.label ?? active?.location ?? '—'
  })

  return (
    <div className="glass-panel relative h-[520px] overflow-hidden">
      <div className="panel-header px-6 pt-4">
        <h2>Machine Model</h2>
        <p className="text-xs uppercase tracking-widest text-slate-500">
          Drag to orbit · click a point to move the active sensor
        </p>
      </div>
      <Canvas shadows camera={{ position: [9, 5, 10], fov: 40 }}>
        <color attach="background" args={['#0a0f1e']} />
        <fog attach="fog" args={['#0a0f1e', 16, 34]} />
        <ambientLight intensity={0.5} />
        <spotLight position={[6, 12, 6]} intensity={1.6} castShadow angle={0.4} penumbra={0.6} />
        <directionalLight position={[-6, 5, -3]} intensity={0.5} color="#7dd3fc" />
        <gridHelper args={[24, 24, '#1e293b', '#111827']} position={[0, 0, 0]} />
        <Suspense fallback={null}>
          <MachineAssembly motion={motion} exaggeration={exaggeration} slowmo={slowmo} />
        </Suspense>
        <OrbitControls enablePan={false} maxPolarAngle={Math.PI / 2.1} minDistance={6} maxDistance={16} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-6 rounded-full bg-slate-900/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-sky-200">
        Active sensor · {activeLocation}
      </div>
    </div>
  )
}

function MachineAssembly({
  motion,
  exaggeration,
  slowmo,
}: {
  motion?: MotionDescriptor
  exaggeration: number
  slowmo: number
}) {
  const sensors = useSimulatorStore(state => state.sensors)
  const activeSensorId = useSimulatorStore(state => state.activeSensorId)
  const setSensorLocation = useSimulatorStore(state => state.setSensorLocation)
  const faultId = useSimulatorStore(state => state.fault.id)
  const severity = useSimulatorStore(state => state.fault.severity)

  const shaftRef = useRef<THREE.Group>(null)
  const motorGroupRef = useRef<THREE.Group>(null)
  const pumpGroupRef = useRef<THREE.Group>(null)
  const couplingRef = useRef<THREE.Mesh>(null)
  const impellerRef = useRef<THREE.Group>(null)
  const sourceGlowRef = useRef<THREE.Mesh>(null)

  const orbitAmplitude = (motion?.orbitMajor ?? 0.4) * exaggeration * 0.002
  const axialAmplitude = (motion?.axial ?? 0.1) * exaggeration * 0.001

  const source = responseProfileFor(faultId).source
  const sourcePosition = SOURCE_POSITIONS[source]
  const sourceColor = motion?.cue.color ?? '#f43f5e'

  const activeSensor = sensors.find(sensor => sensor.id === activeSensorId)
  const activePoint = MEASUREMENT_POINTS.find(point => point.location === activeSensor?.location)

  useFrame(state => {
    const t = state.clock.elapsedTime * slowmo
    const spin = state.clock.elapsedTime * slowmo * 6
    const wobble = t * 3
    const radial = Math.sin(wobble) * orbitAmplitude
    const axial = Math.cos(wobble + (motion?.phaseLag ?? 0)) * axialAmplitude

    if (shaftRef.current) {
      shaftRef.current.rotation.x = spin
    }
    if (impellerRef.current) {
      impellerRef.current.rotation.x = spin
    }
    if (motorGroupRef.current) {
      motorGroupRef.current.position.y = 0.85 + radial
      motorGroupRef.current.position.z = axial * 0.3
      motorGroupRef.current.rotation.x = Math.sin(wobble * 0.3) * 0.01 * exaggeration
    }
    if (pumpGroupRef.current) {
      pumpGroupRef.current.position.y = 0.92 + radial * 0.8
      pumpGroupRef.current.rotation.z = Math.cos(wobble * 0.4) * 0.015 * exaggeration
    }
    if (couplingRef.current) {
      couplingRef.current.position.z = axial
      couplingRef.current.rotation.x = spin
    }
    if (sourceGlowRef.current) {
      const pulse = 0.9 + 0.25 * Math.sin(state.clock.elapsedTime * 4)
      sourceGlowRef.current.scale.setScalar(pulse)
    }
  })

  return (
    <group>
      <BasePlate />
      <FoundationBolts />
      <group ref={motorGroupRef} position={[-2.6, 0.85, 0]}>
        <Motor />
      </group>
      <group ref={pumpGroupRef} position={[2.4, 0.95, 0]}>
        <Pump impellerRef={impellerRef} />
      </group>
      <group ref={shaftRef} position={[0, 0.9, 0]}>
        <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.15, 0.15, 6.2, 32]} />
          <meshStandardMaterial color="#cbd5f5" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>
      <mesh ref={couplingRef} castShadow position={[0, 0.95, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.45, 0.45, 0.8, 32]} />
        <meshStandardMaterial color="#f87171" metalness={0.8} roughness={0.2} emissive="#7f1d1d" emissiveIntensity={0.3} />
      </mesh>
      <BearingBlocks />
      <Pipework />

      {/* Fault source highlight — energy radiates from here. */}
      <mesh ref={sourceGlowRef} position={sourcePosition}>
        <sphereGeometry args={[0.32 + severity * 0.3, 24, 24]} />
        <meshBasicMaterial color={sourceColor} transparent opacity={0.28} />
      </mesh>
      <Html position={[sourcePosition[0], sourcePosition[1] + 0.7, sourcePosition[2]]} center>
        <span className="whitespace-nowrap rounded-full bg-rose-500/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white shadow">
          Fault source
        </span>
      </Html>

      {/* Clickable measurement points. */}
      {MEASUREMENT_POINTS.map(point => {
        const sensorsHere = sensors.filter(sensor => sensor.location === point.location)
        const isActive = activeSensor?.location === point.location
        return (
          <MeasurementMarker
            key={point.location}
            point={point}
            occupied={sensorsHere.length > 0}
            isActive={isActive}
            sensorsHere={sensorsHere}
            onSelect={() => {
              if (activeSensorId) setSensorLocation(activeSensorId, point.location)
            }}
          />
        )
      })}

      {/* The active sensor rendered as an accelerometer with a cable. */}
      {activePoint && activeSensor && (
        <SensorProbe position={activePoint.position} color={axisColor(activeSensor.axis)} />
      )}

      <HandheldAnalyzer />
    </group>
  )
}

function MeasurementMarker({
  point,
  occupied,
  isActive,
  sensorsHere,
  onSelect,
}: {
  point: MeasurementPoint
  occupied: boolean
  isActive: boolean
  sensorsHere: Sensor[]
  onSelect: () => void
}) {
  const ringColor = isActive ? '#38bdf8' : occupied ? '#a3e635' : '#64748b'
  return (
    <group position={point.position}>
      <mesh
        onClick={event => {
          event.stopPropagation()
          onSelect()
        }}
        onPointerOver={event => {
          event.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'default'
        }}
      >
        {/* Slightly larger invisible hit area for easier clicking. */}
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.03, 12, 28]} />
        <meshStandardMaterial color={ringColor} emissive={ringColor} emissiveIntensity={isActive ? 0.8 : 0.3} />
      </mesh>
      <Html position={[0, 0.34, 0]} center>
        <span
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold shadow ${
            isActive ? 'bg-sky-500 text-white' : 'bg-white/85 text-slate-700'
          }`}
        >
          {point.label}
          {sensorsHere.length > 0 && (
            <span className="ml-1 rounded-full bg-emerald-500/90 px-1 text-[9px] text-white">{sensorsHere.length}</span>
          )}
        </span>
      </Html>
    </group>
  )
}

function SensorProbe({ position, color }: { position: [number, number, number]; color: string }) {
  // A coiled cable from the accelerometer to the handheld analyzer.
  const cableGeometry = useMemo(() => {
    const start = new THREE.Vector3(position[0], position[1] + 0.18, position[2])
    const end = new THREE.Vector3(5.6, 1.4, 2.8)
    const mid = new THREE.Vector3(
      (start.x + end.x) / 2,
      Math.max(start.y, end.y) + 1.4,
      (start.z + end.z) / 2 + 0.6,
    )
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
    return new THREE.TubeGeometry(curve, 40, 0.03, 8, false)
  }, [position])

  return (
    <group>
      <group position={[position[0], position[1] + 0.02, position[2]]}>
        {/* Magnetic base */}
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.12, 0.14, 0.08, 24]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
        </mesh>
        {/* Accelerometer body */}
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.09, 0.1, 0.22, 24]} />
          <meshStandardMaterial color={color} metalness={0.5} roughness={0.3} emissive={color} emissiveIntensity={0.35} />
        </mesh>
        {/* Connector top */}
        <mesh position={[0, 0.33, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 0.09, 16]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>
      <mesh geometry={cableGeometry}>
        <meshStandardMaterial color="#0f172a" roughness={0.6} />
      </mesh>
    </group>
  )
}

function HandheldAnalyzer() {
  return (
    <group position={[5.9, 1.0, 2.8]} rotation={[0, -0.5, 0]}>
      {/* Body */}
      <mesh castShadow>
        <boxGeometry args={[0.9, 1.7, 0.18]} />
        <meshStandardMaterial color="#111827" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Screen */}
      <mesh position={[0, 0.42, 0.1]}>
        <boxGeometry args={[0.72, 0.62, 0.02]} />
        <meshStandardMaterial color="#0b3b2e" emissive="#10b981" emissiveIntensity={0.5} />
      </mesh>
      {/* Keypad hint */}
      <mesh position={[0, -0.42, 0.1]}>
        <boxGeometry args={[0.72, 0.62, 0.02]} />
        <meshStandardMaterial color="#1f2937" metalness={0.3} roughness={0.6} />
      </mesh>
      <Html position={[0, 1.05, 0]} center>
        <span className="whitespace-nowrap rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-300 shadow">
          Analyzer
        </span>
      </Html>
    </group>
  )
}

function BearingBlocks() {
  return (
    <>
      <mesh position={[-1.25, 0.55, 0]} castShadow>
        <boxGeometry args={[0.5, 0.7, 0.7]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[1.4, 0.55, 0]} castShadow>
        <boxGeometry args={[0.5, 0.7, 0.7]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
      </mesh>
    </>
  )
}

function BasePlate() {
  return (
    <group>
      <mesh position={[0, 0.18, 0]} receiveShadow>
        <boxGeometry args={[11, 0.36, 3.4]} />
        <meshStandardMaterial color="#16a34a" metalness={0.25} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[11.4, 0.1, 3.8]} />
        <meshStandardMaterial color="#14532d" metalness={0.2} roughness={0.7} />
      </mesh>
    </group>
  )
}

function FoundationBolts() {
  const bolts = [
    [-4.8, 0.4, -1.4],
    [-4.8, 0.4, 1.4],
    [4.8, 0.4, -1.4],
    [4.8, 0.4, 1.4],
    [0, 0.4, -1.5],
    [0, 0.4, 1.5],
  ]
  return (
    <group>
      {bolts.map(([x, y, z]) => (
        <mesh key={`${x}-${z}`} position={[x, y, z]}>
          <cylinderGeometry args={[0.09, 0.09, 0.5]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

const Motor = () => (
  <group>
    {/* Motor feet / pedestal */}
    <mesh position={[0, -0.55, 0]} castShadow>
      <boxGeometry args={[3.2, 0.4, 1.6]} />
      <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.4} />
    </mesh>
    {/* Translucent motor casing — x-ray look from the reference. */}
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[0.92, 0.92, 2.8, 48]} />
      <meshStandardMaterial
        color="#38bdf8"
        metalness={0.3}
        roughness={0.2}
        transparent
        opacity={0.4}
        emissive="#0ea5e9"
        emissiveIntensity={0.25}
      />
    </mesh>
    {/* Cooling fins */}
    {Array.from({ length: 10 }).map((_, idx) => (
      <mesh key={idx} rotation={[0, 0, Math.PI / 2]} position={[-1.2 + idx * 0.26, 0, 0]}>
        <torusGeometry args={[0.94, 0.02, 8, 40]} />
        <meshStandardMaterial color="#0ea5e9" metalness={0.5} roughness={0.3} />
      </mesh>
    ))}
    {/* End bells */}
    <mesh rotation={[0, 0, Math.PI / 2]} position={[1.4, 0, 0]} castShadow>
      <cylinderGeometry args={[0.95, 0.95, 0.3, 40]} />
      <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
    </mesh>
    <mesh rotation={[0, 0, Math.PI / 2]} position={[-1.4, 0, 0]} castShadow>
      <cylinderGeometry args={[0.95, 0.95, 0.3, 40]} />
      <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
    </mesh>
    {/* Terminal box */}
    <mesh position={[0.2, 0.7, -0.6]} castShadow>
      <boxGeometry args={[0.7, 0.45, 0.7]} />
      <meshStandardMaterial color="#0f172a" />
    </mesh>
    {/* Fan cowl */}
    <mesh rotation={[0, 0, Math.PI / 2]} position={[-1.65, 0, 0]} castShadow>
      <cylinderGeometry args={[0.7, 0.6, 0.3, 40]} />
      <meshStandardMaterial color="#1f2937" metalness={0.4} roughness={0.4} />
    </mesh>
    {[-1.2, 1.2].map(z => (
      <mesh key={`foot-${z}`} position={[0.4, -0.75, z / 2]} castShadow>
        <boxGeometry args={[0.8, 0.2, 0.4]} />
        <meshStandardMaterial color="#0b1220" metalness={0.3} roughness={0.5} />
      </mesh>
    ))}
  </group>
)

const Pump = ({ impellerRef }: { impellerRef: React.RefObject<THREE.Group> }) => (
  <group>
    <mesh position={[0, -0.6, 0]} castShadow>
      <boxGeometry args={[2.4, 0.4, 1.6]} />
      <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.4} />
    </mesh>
    {/* Volute casing — translucent so the impeller shows through. */}
    <mesh position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[1.05, 1.05, 0.7, 48]} />
      <meshStandardMaterial
        color="#7dd3fc"
        metalness={0.3}
        roughness={0.2}
        transparent
        opacity={0.32}
        emissive="#0ea5e9"
        emissiveIntensity={0.2}
      />
    </mesh>
    {/* Suction / discharge nozzles */}
    <mesh position={[0.2, 1.1, 0]} castShadow>
      <cylinderGeometry args={[0.3, 0.3, 0.9, 28]} />
      <meshStandardMaterial color="#0ea5e9" metalness={0.4} roughness={0.35} transparent opacity={0.5} />
    </mesh>
    <mesh position={[-0.9, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
      <cylinderGeometry args={[0.35, 0.35, 0.6, 28]} />
      <meshStandardMaterial color="#0ea5e9" metalness={0.4} roughness={0.35} transparent opacity={0.5} />
    </mesh>
    {/* Spinning impeller with curved blades. */}
    <group ref={impellerRef} position={[0.2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[0.18, 0.18, 0.66, 20]} />
        <meshStandardMaterial color="#f97316" metalness={0.6} roughness={0.3} />
      </mesh>
      {Array.from({ length: 7 }).map((_, idx) => {
        const angle = (idx / 7) * Math.PI * 2
        return (
          <mesh
            key={idx}
            position={[Math.cos(angle) * 0.45, 0, Math.sin(angle) * 0.45]}
            rotation={[0, -angle + 0.6, 0]}
          >
            <boxGeometry args={[0.5, 0.5, 0.04]} />
            <meshStandardMaterial color="#fb923c" metalness={0.5} roughness={0.35} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.85, 0.85, 0.03, 40]} />
        <meshStandardMaterial color="#f97316" metalness={0.4} roughness={0.4} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  </group>
)

function Pipework() {
  return (
    <group>
      <mesh position={[2.6, 1.9, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 1.4, 24]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[2.6, 2.6, 0]} castShadow>
        <boxGeometry args={[0.9, 0.12, 0.9]} />
        <meshStandardMaterial color="#64748b" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  )
}
