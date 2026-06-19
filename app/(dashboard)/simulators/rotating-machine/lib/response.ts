import type {
  Directivity,
  FaultId,
  MeasurementLocation,
  ResponseProfile,
  Sensor,
  SourceZone,
} from '../types'

/**
 * Spatial / directional response model.
 *
 * Vibration energy from a fault is carried along the shaft and casing and
 * decays with distance from its source, while the measurement axis determines
 * how much of that energy a sensor actually sees. This lets the user move a
 * sensor between measurement points and watch the spectrum and time waveform
 * change to match the fault being studied.
 */

// Normalised axial position along the train (0 = motor outboard, 1 = pump outboard).
const locationAxialPosition: Record<MeasurementLocation, number> = {
  MOTOR_NDE: 0,
  MOTOR_DE: 0.34,
  COUPLING: 0.5,
  PUMP_DE: 0.66,
  PUMP_NDE: 1,
  BASE: 0.5,
}

const sourceAxialPosition: Record<SourceZone, number> = {
  motor_nde_bearing: 0,
  motor_rotor: 0.18,
  motor_de_bearing: 0.34,
  coupling: 0.5,
  pump_de_bearing: 0.66,
  pump_impeller: 0.92,
  structure: 0.5,
}

/** Single source of truth for where each fault lives and how it radiates. */
export const faultResponseProfiles: Record<FaultId, ResponseProfile> = {
  unbalance: { source: 'motor_rotor', directivity: 'radial' },
  misalignment: { source: 'coupling', directivity: 'broad' },
  soft_foot: { source: 'structure', directivity: 'broad' },
  looseness: { source: 'structure', directivity: 'broad' },
  bent_shaft: { source: 'motor_rotor', directivity: 'radial' },
  eccentricity: { source: 'motor_rotor', directivity: 'radial' },
  bearing_bpfo: { source: 'motor_de_bearing', directivity: 'broad' },
  bearing_bpfi: { source: 'motor_de_bearing', directivity: 'broad' },
  bearing_bsf: { source: 'motor_de_bearing', directivity: 'broad' },
  bearing_ftf: { source: 'motor_de_bearing', directivity: 'broad' },
  gear_mesh: { source: 'coupling', directivity: 'broad' },
  gear_chipped: { source: 'coupling', directivity: 'broad' },
  belt: { source: 'coupling', directivity: 'broad' },
  resonance: { source: 'structure', directivity: 'broad' },
  cavitation: { source: 'pump_impeller', directivity: 'axial' },
}

export function responseProfileFor(faultId: FaultId): ResponseProfile {
  return faultResponseProfiles[faultId] ?? { source: 'motor_rotor', directivity: 'radial' }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function axisFactor(directivity: Directivity, axis: Sensor['axis']): number {
  switch (directivity) {
    case 'radial':
      // Strong horizontally, slightly less vertically, weak axially.
      return axis === 'X' ? 1 : axis === 'Y' ? 0.85 : 0.25
    case 'axial':
      return axis === 'Z' ? 1 : 0.3
    case 'torsional':
      return axis === 'Z' ? 0.5 : 0.75
    case 'broad':
    default:
      return axis === 'X' ? 0.95 : axis === 'Y' ? 0.85 : 0.7
  }
}

/**
 * Returns the response gain (≈0.03–1.3) a sensor sees for a given fault. The
 * gain combines proximity to the source along the train with the sensor axis.
 */
export function locationResponse(profile: ResponseProfile, sensor: Sensor): number {
  const { source, directivity } = profile
  const isStructural = source === 'structure'
  const measuringStructure = sensor.location === 'BASE'

  const distance = Math.abs(
    locationAxialPosition[sensor.location] - sourceAxialPosition[source],
  )

  // Structural faults excite the whole frame fairly evenly; rotating-element
  // faults decay quickly as you walk away from the source bearing.
  let proximity = isStructural ? 0.85 : 0.12 + 0.88 * Math.exp(-3 * distance)

  if (isStructural) {
    // Soft foot / looseness read best on the feet and baseplate.
    proximity *= measuringStructure ? 1.15 : 0.7
  } else if (measuringStructure) {
    // Shaft-borne energy only partly couples into the baseplate.
    proximity *= 0.5
  }

  return clamp(proximity * axisFactor(directivity, sensor.axis), 0.03, 1.3)
}
