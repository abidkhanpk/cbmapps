import type { Metadata } from 'next'

import BalSimApp from './client/BalSimApp'
import './styles/balsim.css'

export const metadata: Metadata = {
  title: 'Rotor Balancing Simulator',
  description:
    'Two-plane rigid-rotor balancing training simulator, ported exactly from the BalSim Java applet.',
}

export default function RotorBalancingSimulatorPage() {
  return <BalSimApp />
}
