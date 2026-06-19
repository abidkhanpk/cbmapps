import type { Metadata } from 'next'

import { RotatingMachineAppLoader } from './client/RotatingMachineAppLoader'
import './styles/simulator.css'

export const metadata: Metadata = {
  title: 'Rotating Machine Fault Simulator',
  description: 'Interactive vibration diagnostics lab for rotating machinery faults.',
}

export default function RotatingMachineSimulatorPage() {
  return (
    <section className="rotating-machine-page">
      <div className="simulator-shell">
        <RotatingMachineAppLoader />
      </div>
    </section>
  )
}
