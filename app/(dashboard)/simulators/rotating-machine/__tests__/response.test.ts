import { describe, expect, it } from 'vitest'

import { locationResponse, responseProfileFor } from '../lib/response'
import type { Sensor } from '../types'

const sensorAt = (location: Sensor['location'], axis: Sensor['axis'] = 'X'): Sensor => ({
  id: `${location}-${axis}`,
  location,
  axis,
})

describe('location response model', () => {
  it('attenuates a bearing fault as the sensor moves away from the source bearing', () => {
    const profile = responseProfileFor('bearing_bpfo') // source: motor drive-end bearing
    const atSource = locationResponse(profile, sensorAt('MOTOR_DE'))
    const farAway = locationResponse(profile, sensorAt('PUMP_NDE'))
    expect(atSource).toBeGreaterThan(farAway)
    expect(farAway).toBeGreaterThan(0) // energy still transmits, just weaker
  })

  it('makes radial faults strongest on radial axes and weak axially', () => {
    const profile = responseProfileFor('unbalance')
    const horizontal = locationResponse(profile, sensorAt('MOTOR_DE', 'X'))
    const axial = locationResponse(profile, sensorAt('MOTOR_DE', 'Z'))
    expect(horizontal).toBeGreaterThan(axial)
  })

  it('reads structural faults strongest on the baseplate', () => {
    const profile = responseProfileFor('soft_foot')
    const base = locationResponse(profile, sensorAt('BASE'))
    const bearing = locationResponse(profile, sensorAt('MOTOR_DE'))
    expect(base).toBeGreaterThan(bearing)
  })

  it('places cavitation response at the pump end', () => {
    const profile = responseProfileFor('cavitation')
    const pump = locationResponse(profile, sensorAt('PUMP_NDE', 'Z'))
    const motor = locationResponse(profile, sensorAt('MOTOR_NDE', 'Z'))
    expect(pump).toBeGreaterThan(motor)
  })
})
