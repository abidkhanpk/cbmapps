// Flexible-rotor branch for the Rotor Balancing Simulator.
//
// Two-degree-of-freedom modal model for a centre-hung rotor: two
// bearing-plane masses (M/2 each) on mount springs (Mount stiffness
// slider) coupled by shaft stiffness (bearing separation). Mode 1 is
// in-phase at the bearings, mode 2 out-of-phase. These are lumped
// bearing-plane modes (the soft-support bounce/rocking regime), not
// shaft bending shapes; see the module README and the in-app help.
//
// Branch rule (Abid, Dec 30 2026): at or below 0.80 * Fn1, and always
// for overhung mounting, the exact original rigid code path runs and
// nothing in this file affects the readings. Only beyond that check
// does the flexible branch below apply modal factors to the in-phase
// and out-of-phase force components.
import { Complex } from "./Complex";
import type { RigidRotor } from "./RigidRotor";

// Calibration: default rotor (241.715 kg, bearing separation 1.0 m) at
// mount slider 50 gives Fn1 = 50 Hz and Fn2 = 90 Hz (ratio 1.80), so the default
// setup at 1800 rpm (30 Hz) stays in the rigid branch.
const REFERENCE_MASS_KG = 241.71544365996223;
const REFERENCE_PLANE_MASS_KG = REFERENCE_MASS_KG / 2.0;
const MOUNT_STIFFNESS_REF_N_PER_M =
  REFERENCE_PLANE_MASS_KG * Math.pow(2.0 * Math.PI * 50.0, 2);
const SHAFT_COUPLING_REF_N_PER_M =
  (REFERENCE_PLANE_MASS_KG *
    (Math.pow(2.0 * Math.PI * 90.0, 2) - Math.pow(2.0 * Math.PI * 50.0, 2))) /
  2.0;

// Mount slider 0..100 maps logarithmically to mount stiffness:
// soft-to-rigid is a 25:1 stiffness range (5:1 in Fn1).
const MOUNT_STIFFNESS_RANGE = 25.0;

// Second-mode damping is a fixed multiple of first-mode damping
// (single zeta slider; Abid's pick 11B).
export const ZETA2_MULTIPLIER = 1.5;
export const ZETA_MIN_PERCENT = 1.0;
export const ZETA_MAX_PERCENT = 15.0;
export const ZETA_DEFAULT_PERCENT = 8.0;

// Rigid branch holds at or below this fraction of Fn1 (the lower edge
// of the ISO 21940-12 amplified-vibration range, 80-120% of Fn).
export const RIGID_BRANCH_MAX_RATIO = 0.8;

export interface NaturalFrequencies {
  fn1Hz: number;
  fn2Hz: number;
}

export function naturalFrequencies(
  totalMassKg: number,
  mountStiffnessSlider: number,
  bearingSeparationM: number,
  // Rotor centre position between the bearings, 0..1 (0.5 = midspan).
  centreU: number = 0.5,
): NaturalFrequencies {
  const planeMass = totalMassKg / 2.0;
  const level = mountStiffnessSlider / 100.0;
  const mountStiffness =
    MOUNT_STIFFNESS_REF_N_PER_M *
    Math.pow(MOUNT_STIFFNESS_RANGE, level - 0.5);
  // Shaft coupling stiffness falls with the cube of the span, as for a
  // beam between the bearings.
  const shaftCoupling =
    SHAFT_COUPLING_REF_N_PER_M / Math.pow(bearingSeparationM, 3);
  let fn1Hz = Math.sqrt(mountStiffness / planeMass) / (2.0 * Math.PI);
  let fn2Hz =
    Math.sqrt((mountStiffness + 2.0 * shaftCoupling) / planeMass) /
    (2.0 * Math.PI);
  // Bearing span: a longer span is a more flexible shaft, so both
  // criticals fall (mode 1 more than mode 2, whose coupling term
  // already carries the span-cubed shaft stiffness). Exponents are
  // between the support-bounce limit (no span effect) and the
  // lumped-mass-on-beam limit (Fn proportional to span^-1.5).
  fn1Hz *= Math.pow(bearingSeparationM, -0.75);
  fn2Hz *= Math.pow(bearingSeparationM, -0.5);
  // Axial position: modal participation follows the mode shape at the
  // rotor centre. Moving the rotor off midspan toward a bearing puts
  // its mass where mode 1 deflects less, raising Fn1; for mode 2 the
  // centre starts at the node, so moving off centre lowers Fn2 from
  // its midspan value. Factors are 1.0 at midspan (calibration point)
  // and capped so extreme positions stay in a sane range.
  const u = Math.min(0.95, Math.max(0.05, centreU));
  const shape1 = Math.sin(Math.PI * u);
  fn1Hz *= Math.min(1.35, 1.0 / Math.sqrt(shape1));
  const shape2 = Math.abs(Math.sin(2.0 * Math.PI * u));
  fn2Hz *= (1.08 - 0.16 * shape2) / 1.08;
  // Modes must stay ordered and separated.
  if (fn2Hz < fn1Hz * 1.15) fn2Hz = fn1Hz * 1.15;
  return { fn1Hz, fn2Hz };
}

// Rotor centre position between the bearings, for naturalFrequencies.
export function rotorCentreU(rotor: RigidRotor): number {
  return (
    (rotor.getAxialPosition() + rotor.getWidth() / 2.0) /
    rotor.getBearingSeparation()
  );
}

export function zeta2FromZeta1(zeta1: number): number {
  return zeta1 * ZETA2_MULTIPLIER;
}

// The explicit branch check. Flexible physics applies only to a
// centre-hung rotor running beyond 0.80 * Fn1.
export function isFlexibleBranch(
  overhung: boolean,
  runningSpeedHz: number,
  fn1Hz: number,
): boolean {
  return !overhung && runningSpeedHz > RIGID_BRANCH_MAX_RATIO * fn1Hz;
}

interface Cartesian {
  re: number;
  im: number;
}

function toCartesian(c: Complex): Cartesian {
  const rad = (c.getAng() * Math.PI) / 180.0;
  return { re: c.getMag() * Math.cos(rad), im: c.getMag() * Math.sin(rad) };
}

function fromCartesian(v: Cartesian): Complex {
  const mag = Math.sqrt(v.re * v.re + v.im * v.im);
  const ang = (Math.atan2(v.im, v.re) * 180.0) / Math.PI;
  return new Complex(mag, ang);
}

function multiply(a: Cartesian, b: Cartesian): Cartesian {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function divide(a: Cartesian, b: Cartesian): Cartesian {
  const denom = b.re * b.re + b.im * b.im;
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

// Modal dynamic factor for one mode at speed ratio r = f_run / Fn.
// Blends from exactly 1 at r <= 0.80 (so the flexible branch meets the
// rigid branch with no jump) to the standard unbalance response
// r^2 / (1 - r^2 + i*2*zeta*r) at r >= 1: peak 1/(2*zeta) at Fn,
// phase -90 degrees at Fn, approaching -180 degrees above it
// (self-centring). Exported for tests and the help values.
export function modalFactor(ratio: number, zeta: number): Complex {
  let g: number;
  if (ratio <= RIGID_BRANCH_MAX_RATIO) {
    g = 0.0;
  } else if (ratio >= 1.0) {
    g = 1.0;
  } else {
    const t = (ratio - RIGID_BRANCH_MAX_RATIO) / (1.0 - RIGID_BRANCH_MAX_RATIO);
    g = t * t * (3.0 - 2.0 * t);
  }
  const modal = divide(
    { re: ratio * ratio, im: 0 },
    { re: 1.0 - ratio * ratio, im: 2.0 * zeta * ratio },
  );
  return fromCartesian({
    re: 1.0 - g + g * modal.re,
    im: g * modal.im,
  });
}

export interface FlexibleState {
  overhung: boolean;
  mountStiffnessSlider: number;
  // First-mode damping ratio as a fraction (0.08 = 8%).
  zeta1: number;
}

// Flexible-branch bearing displacement. The bearing force phasors are
// split into in-phase (static/bounce) and out-of-phase (couple/rocking)
// components; each is scaled by its mode's factor, then divided by the
// same bearing impedance the rigid branch uses.
export function flexibleVibration(
  rotor: RigidRotor,
  bearingNo: number,
  opSpeedRadPerSec: number,
  noiseFactor: number,
  state: FlexibleState,
): Complex {
  const runningHz = opSpeedRadPerSec / (2.0 * Math.PI);
  const { fn1Hz, fn2Hz } = naturalFrequencies(
    rotor.getTotalMass(),
    state.mountStiffnessSlider,
    rotor.getBearingSeparation(),
    rotorCentreU(rotor),
  );
  const force1 = toCartesian(rotor.getBearingForce(1, opSpeedRadPerSec));
  const force2 = toCartesian(rotor.getBearingForce(2, opSpeedRadPerSec));
  const inPhase: Cartesian = {
    re: (force1.re + force2.re) / 2.0,
    im: (force1.im + force2.im) / 2.0,
  };
  const outOfPhase: Cartesian = {
    re: (force1.re - force2.re) / 2.0,
    im: (force1.im - force2.im) / 2.0,
  };
  const h1 = toCartesian(modalFactor(runningHz / fn1Hz, state.zeta1));
  const h2 = toCartesian(
    modalFactor(runningHz / fn2Hz, zeta2FromZeta1(state.zeta1)),
  );
  const sign = bearingNo === 1 ? 1.0 : -1.0;
  const modalForce: Cartesian = {
    re:
      multiply(inPhase, h1).re + sign * multiply(outOfPhase, h2).re,
    im:
      multiply(inPhase, h1).im + sign * multiply(outOfPhase, h2).im,
  };
  const impedance = toCartesian(rotor.getBearingImpedance(bearingNo));
  const vib = fromCartesian(divide(modalForce, impedance));
  return rotor.applyMeasurementNoise(vib, noiseFactor);
}

// Visual flexing amplitudes for the sketch: how strongly each mode is
// excited at the current speed, weighted by how the actual unbalance
// force splits between in-phase (mode 1) and out-of-phase (mode 2).
// Amplitude is in sketch metres (exaggerated, capped); phase is the
// modal response phase so the shape flips above each critical.
export interface FlexAmplitudes {
  mode1Amp: number;
  mode1PhaseDeg: number;
  mode2Amp: number;
  mode2PhaseDeg: number;
}

export function flexAmplitudes(
  rotor: RigidRotor,
  runningSpeedHz: number,
  state: FlexibleState,
): FlexAmplitudes {
  const zero: FlexAmplitudes = {
    mode1Amp: 0,
    mode1PhaseDeg: 0,
    mode2Amp: 0,
    mode2PhaseDeg: 0,
  };
  const { fn1Hz, fn2Hz } = naturalFrequencies(
    rotor.getTotalMass(),
    state.mountStiffnessSlider,
    rotor.getBearingSeparation(),
    rotorCentreU(rotor),
  );
  if (!isFlexibleBranch(state.overhung, runningSpeedHz, fn1Hz)) return zero;
  const omega = runningSpeedHz * 2.0 * Math.PI;
  const force1 = toCartesian(rotor.getBearingForce(1, omega));
  const force2 = toCartesian(rotor.getBearingForce(2, omega));
  const inPhase: Cartesian = {
    re: (force1.re + force2.re) / 2.0,
    im: (force1.im + force2.im) / 2.0,
  };
  const outOfPhase: Cartesian = {
    re: (force1.re - force2.re) / 2.0,
    im: (force1.im - force2.im) / 2.0,
  };
  const magIn = Math.sqrt(inPhase.re ** 2 + inPhase.im ** 2);
  const magOut = Math.sqrt(outOfPhase.re ** 2 + outOfPhase.im ** 2);
  const total = magIn + magOut;
  if (total === 0) return zero;
  const visual = (
    ratio: number,
    zeta: number,
    weight: number,
    force: Cartesian,
  ) => {
    const h = toCartesian(modalFactor(ratio, zeta));
    // Visual amplitude follows modal displacement magnitude |H|: peak
    // at Fn, decaying above it toward the small self-centred residual.
    // (Using |H-1| would wrongly keep full bending far above Fn,
    // because H tends to -1 there, not 0.) The gate factor keeps the
    // shape at zero in the rigid branch and grows it through 0.80..1.
    const hMag = Math.sqrt(h.re ** 2 + h.im ** 2);
    let gate: number;
    if (ratio <= RIGID_BRANCH_MAX_RATIO) gate = 0.0;
    else if (ratio >= 1.0) gate = 1.0;
    else {
      const t = (ratio - RIGID_BRANCH_MAX_RATIO) / (1.0 - RIGID_BRANCH_MAX_RATIO);
      gate = t * t * (3.0 - 2.0 * t);
    }
    // Subtract the rigid-eccentricity baseline (0.7 of it) so the
    // visible bending decays to near zero well above the critical,
    // instead of holding the self-centred residual bow at full size.
    const amp = Math.min(0.16, 0.02 * gate * Math.max(0, hMag - 1.0)) * weight;
    const phaseDeg =
      ((Math.atan2(h.im, h.re) + Math.atan2(force.im, force.re)) * 180.0) /
      Math.PI;
    return { amp, phaseDeg };
  };
  const m1 = visual(runningSpeedHz / fn1Hz, state.zeta1, magIn / total, inPhase);
  const m2 = visual(
    runningSpeedHz / fn2Hz,
    zeta2FromZeta1(state.zeta1),
    magOut / total,
    outOfPhase,
  );
  return {
    mode1Amp: m1.amp,
    mode1PhaseDeg: m1.phaseDeg,
    mode2Amp: m2.amp,
    mode2PhaseDeg: m2.phaseDeg,
  };
}
