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

// Visual flexing amplitudes for the sketch. This is a mode-shape
// display for the resonance zone the rotor is in, not a second
// physics path: the readings always use the physical modal force
// split in flexibleVibration above. Amplitude is in sketch metres
// (exaggerated); phase is the modal response phase so the shape
// flips above each critical.
//
// Resonance zone for the display: flexing fades in from 0.80 * Fn,
// peaks at Fn, and fades back to exactly zero at the upper edge.
// Damping sets the physical width of a resonance (half-power
// bandwidth about 2 * zeta * Fn, Q = 1 / (2 * zeta)), so the upper
// edge is the later of the standard amplified-vibration limit
// 1.20 * Fn and the half-power edge (1 + zeta) * Fn. The second
// term only takes over for zeta above 20% (mode 2 at high slider
// settings). Above the zone the real shaft bow settles toward the
// self-centred eccentricity; the display ends there so the shape
// of the next mode is not masked by the previous mode's tail.
export function resonanceZoneUpperRatio(zeta: number): number {
  return Math.max(1.2, 1.0 + zeta);
}

function smoothstep(t: number): number {
  const x = Math.min(1.0, Math.max(0.0, t));
  return x * x * (3.0 - 2.0 * x);
}

export function resonanceZoneWindow(ratio: number, zeta: number): number {
  if (ratio <= RIGID_BRANCH_MAX_RATIO) return 0.0;
  if (ratio < 1.0) {
    return smoothstep((ratio - RIGID_BRANCH_MAX_RATIO) / 0.2);
  }
  const upper = resonanceZoneUpperRatio(zeta);
  if (ratio >= upper) return 0.0;
  return 1.0 - smoothstep((ratio - 1.0) / (upper - 1.0));
}

// Peak visual deflection of one mode shape, in sketch metres. Both
// modes share it so the S-shape is as visible as the arch even
// though zeta2 (and therefore its lower peak amplification) is
// higher; the damping still shapes how fast the display grows and
// fades through the zone via the modal factor below.
const FLEX_PEAK_AMP_M = 0.09;

// Display amplitude of one mode before excitation weighting:
// resonance-zone window times the modal amplification normalised
// to its own peak, square-root compressed so the shape is visible
// while approaching the critical, not only exactly on it.
export function visualFlexAmplitude(ratio: number, zeta: number): number {
  const window = resonanceZoneWindow(ratio, zeta);
  if (window === 0.0) return 0.0;
  const h = toCartesian(modalFactor(ratio, zeta));
  const hMag = Math.sqrt(h.re ** 2 + h.im ** 2);
  const peak = 1.0 / (2.0 * zeta);
  const shape = Math.sqrt(
    Math.min(1.0, Math.max(0.0, (hMag - 1.0) / Math.max(0.1, peak - 1.0))),
  );
  return FLEX_PEAK_AMP_M * window * shape;
}

// How much residual unbalance remains, 0..1, so a balanced rotor
// stops flexing. Residual bearing-force magnitude is compared with
// half the sum of the individual excentric forces (the value a
// single centred unbalance gives); square-root compressed so a
// partly corrected rotor still shows its shape.
export function flexResidualScale(
  rotor: RigidRotor,
  omega: number,
  residualForceMag: number,
): number {
  const total = rotor.getExcentricForceMagnitude(omega);
  if (total <= 0.0) return 0.0;
  const ratio = residualForceMag / (0.5 * total);
  if (ratio < 0.0001) return 0.0;
  return Math.sqrt(Math.min(1.0, Math.max(0.0, ratio)));
}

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
  const residualScale = flexResidualScale(rotor, omega, total);
  const visual = (
    ratio: number,
    zeta: number,
    weight: number,
    force: Cartesian,
  ) => {
    const h = toCartesian(modalFactor(ratio, zeta));
    // Excitation weighting with a visibility floor. Physically a
    // pure static unbalance at midspan excites mode 2 almost not at
    // all (it sits at that mode's node) and a pure couple excites
    // mode 1 almost not at all, which left the S-shape invisible at
    // Fn2 in the default static setup. The animation's job is to
    // show the shape of the zone the rotor is in, so the physical
    // weight still scales the shape but never below the floor. The
    // readings are unaffected: they use the true force split.
    const excitation = Math.sqrt(0.35 + 0.65 * weight);
    const amp =
      visualFlexAmplitude(ratio, zeta) * excitation * residualScale;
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
