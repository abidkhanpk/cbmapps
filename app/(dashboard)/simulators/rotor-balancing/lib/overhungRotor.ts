// Overhung flexible branch: disc translation + tilt on beam-plus-
// support flexibility, with gyroscopic forward-whirl stiffening.
// Branch rule is the same as centre-hung: at or below 0.80 * Fn1 the
// exact original rigid code runs; only beyond it does this apply.
import { Complex } from "./Complex";
import type { RigidRotor } from "./RigidRotor";
import {
  flexResidualScale,
  modalFactor,
  visualFlexAmplitude,
  zeta2FromZeta1,
  type FlexibleState,
} from "./flexibleRotor";

const REFERENCE_MASS_KG = 241.71544365996223;
// Calibrated so the default overhung geometry (span 1.0 m, disc centre
// 0.75 m beyond the near bearing, slider 50) gives Fn1 = 40 Hz, so the
// default 1800 rpm stays in the rigid branch (0.75 * Fn1).
const REFERENCE_FN1_HZ = 40.0;
const REFERENCE_OVERHANG_M = 0.75;
const REFERENCE_SPAN_M = 1.0;

export interface OverhungFrequencies {
  fn1Hz: number;
  // Forward-whirl tilt critical, only when one exists in range (wide
  // rotor); null for a thin disc, whose tilt branch rises faster than
  // the 1x line under gyroscopic stiffening.
  fnTiltHz: number | null;
  overhangM: number;
}

export function overhungFrequencies(
  rotor: RigidRotor,
  mountStiffnessSlider: number,
): OverhungFrequencies {
  const span = rotor.getBearingSeparation();
  const centre = rotor.getAxialPosition() + rotor.getWidth() / 2.0;
  const overhang = Math.max(0.05, centre - span);
  // Shaft flexibility at the disc grows as a^2 (L + a); support
  // flexibility is lever-amplified by 1 + 2a/L + 2(a/L)^2.
  const shaftFlex =
    (overhang * overhang * (span + overhang)) /
    (REFERENCE_OVERHANG_M * REFERENCE_OVERHANG_M *
      (REFERENCE_SPAN_M + REFERENCE_OVERHANG_M));
  const lever = (a: number, l: number) => 1 + (2 * a) / l + 2 * (a / l) ** 2;
  const supportFlex =
    lever(overhang, span) / lever(REFERENCE_OVERHANG_M, REFERENCE_SPAN_M);
  const flexibility = 0.5 * shaftFlex + 0.5 * supportFlex;
  const stiffnessFactor = Math.pow(25.0, mountStiffnessSlider / 100.0 - 0.5);
  const fn1Hz =
    REFERENCE_FN1_HZ *
    Math.sqrt(
      (stiffnessFactor / flexibility) *
        (REFERENCE_MASS_KG / rotor.getTotalMass()),
    );
  // Tilt critical: disc polar vs diametral inertia. Thin disc
  // (Ip > Id) gyroscopically stiffens away; wide rotor brings it back.
  const radius = rotor.getRadius();
  const width = rotor.getWidth();
  const ip = 0.5 * radius * radius;
  const id = 0.25 * radius * radius + (width * width) / 12.0;
  const fnTiltHz =
    width > radius ? fn1Hz * 1.9 * Math.sqrt(id / ip) : null;
  return { fn1Hz, fnTiltHz, overhangM: overhang };
}

function toCartesian(c: Complex): { re: number; im: number } {
  const mag = c.getMag();
  const ang = (c.getAng() * Math.PI) / 180.0;
  return { re: mag * Math.cos(ang), im: mag * Math.sin(ang) };
}

export function overhungVibration(
  rotor: RigidRotor,
  bearingNo: number,
  opSpeedRadPerSec: number,
  noiseFactor: number,
  state: FlexibleState,
): Complex {
  const runningHz = opSpeedRadPerSec / (2.0 * Math.PI);
  const { fn1Hz, fnTiltHz } = overhungFrequencies(
    rotor,
    state.mountStiffnessSlider,
  );
  const impedance = rotor.getBearingImpedance(bearingNo);
  const force = toCartesian(rotor.getBearingForce(bearingNo, opSpeedRadPerSec));
  const z = toCartesian(impedance);
  const denom = z.re * z.re + z.im * z.im;
  const rigid = {
    re: (force.re * z.re + force.im * z.im) / denom,
    im: (force.im * z.re - force.re * z.im) / denom,
  };
  // Disc translation mode: same modal factor at both bearings, so the
  // lever-rule ratio and out-of-phase relation are preserved and both
  // readings peak and flip phase together through Fn1.
  const h1 = toCartesian(modalFactor(runningHz / fn1Hz, state.zeta1));
  let re = rigid.re * h1.re - rigid.im * h1.im;
  let im = rigid.re * h1.im + rigid.im * h1.re;
  // Tilt mode (wide rotor only): adds an out-of-phase component,
  // opposite signs at the two bearings.
  if (fnTiltHz !== null) {
    const hT = toCartesian(
      modalFactor(runningHz / fnTiltHz, zeta2FromZeta1(state.zeta1)),
    );
    const sign = bearingNo === 1 ? -1 : 1;
    const k = 0.3 * sign;
    re += k * (rigid.re * (hT.re - 1) - rigid.im * hT.im);
    im += k * (rigid.re * hT.im + rigid.im * (hT.re - 1));
  }
  const mag = Math.sqrt(re * re + im * im);
  const ang = (Math.atan2(im, re) * 180.0) / Math.PI;
  return rotor.applyMeasurementNoise(new Complex(mag, ang), noiseFactor);
}

// Flexing amplitude for the sketch: disc-end maximum, phase flips
// through Fn1, and the display fades to zero at the upper edge of
// the resonance zone (same visual scaling as centre-hung, including
// stopping when the residual unbalance is corrected away).
export function overhungFlexAmplitude(
  rotor: RigidRotor,
  runningSpeedHz: number,
  state: FlexibleState,
): { amp: number; phaseDeg: number } {
  const { fn1Hz } = overhungFrequencies(rotor, state.mountStiffnessSlider);
  const ratio = runningSpeedHz / fn1Hz;
  if (ratio <= 0.8) return { amp: 0, phaseDeg: 0 };
  const h = toCartesian(modalFactor(ratio, state.zeta1));
  const omega = runningSpeedHz * 2.0 * Math.PI;
  const force1 = toCartesian(rotor.getBearingForce(1, omega));
  const force2 = toCartesian(rotor.getBearingForce(2, omega));
  const residualForceMag =
    Math.sqrt(
      ((force1.re + force2.re) / 2.0) ** 2 +
        ((force1.im + force2.im) / 2.0) ** 2,
    ) +
    Math.sqrt(
      ((force1.re - force2.re) / 2.0) ** 2 +
        ((force1.im - force2.im) / 2.0) ** 2,
    );
  return {
    amp:
      visualFlexAmplitude(ratio, state.zeta1) *
      flexResidualScale(rotor, omega, residualForceMag),
    phaseDeg: (Math.atan2(h.im, h.re) * 180.0) / Math.PI,
  };
}
