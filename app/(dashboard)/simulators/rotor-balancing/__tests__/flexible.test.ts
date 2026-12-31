// Flexible-rotor branch checks: Fn calibration, branch check, modal
// factor amplitude/phase, boundary continuity with the rigid branch,
// mode-1 in-phase / mode-2 out-of-phase behaviour, and UI wiring.
// Expected values computed independently from the model formulas.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RigidRotor } from "../lib/RigidRotor";
import { ExcentricMass } from "../lib/ExcentricMass";
import {
  flexAmplitudes,
  flexibleVibration,
  isFlexibleBranch,
  modalFactor,
  naturalFrequencies,
  resonanceZoneUpperRatio,
  resonanceZoneWindow,
  zeta2FromZeta1,
} from "../lib/flexibleRotor";

function close(actual: number, expected: number, tol = 1e-6) {
  expect(
    Math.abs(actual - expected),
    `actual=${actual} expected=${expected}`,
  ).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(expected)));
}

function angleDiff(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

describe("flexible rotor model", () => {
  it("calibration: default rotor, slider 50 gives Fn1 50 Hz, Fn2 90 Hz", () => {
    const rotor = new RigidRotor();
    const { fn1Hz, fn2Hz } = naturalFrequencies(
      rotor.getTotalMass(),
      50,
      rotor.getBearingSeparation(),
    );
    close(fn1Hz, 50.0, 1e-9);
    close(fn2Hz, 90.0, 1e-9);
  });

  it("soft mount lowers Fn1; larger rotor brings both modes below 40 Hz", () => {
    const rotor = new RigidRotor();
    const soft = naturalFrequencies(rotor.getTotalMass(), 0, 1.0);
    close(soft.fn1Hz, 22.3607, 1e-4);
    close(soft.fn2Hz, 78.10, 1e-3);

    rotor.setRadius(1.0);
    const big = naturalFrequencies(rotor.getTotalMass(), 40, 1.0);
    close(big.fn1Hz, 19.3, 0.01);
    close(big.fn2Hz, 39.1, 0.01);
    expect(big.fn1Hz).toBeLessThan(40);
    expect(big.fn2Hz).toBeLessThan(40);
  });

  it("bearing span and axial position move both Fn1 and Fn2", () => {
    const mass = 241.71544365996223;
    const base = naturalFrequencies(mass, 50, 1.0, 0.5);
    const wide = naturalFrequencies(mass, 50, 2.0, 0.5);
    expect(wide.fn1Hz).toBeLessThan(base.fn1Hz);
    expect(wide.fn2Hz).toBeLessThan(base.fn2Hz);
    const narrow = naturalFrequencies(mass, 50, 0.5, 0.5);
    expect(narrow.fn1Hz).toBeGreaterThan(base.fn1Hz);
    expect(narrow.fn2Hz).toBeGreaterThan(base.fn2Hz);
    const offCentre = naturalFrequencies(mass, 50, 1.0, 0.25);
    expect(offCentre.fn1Hz).toBeGreaterThan(base.fn1Hz);
    expect(offCentre.fn2Hz).toBeLessThan(base.fn2Hz);
  });

  it("branch check: rigid at/below 0.80 Fn1, flexible beyond, never overhung", () => {
    expect(isFlexibleBranch(false, 30, 50)).toBe(false); // default setup
    expect(isFlexibleBranch(false, 40, 50)).toBe(false); // exactly 0.80
    expect(isFlexibleBranch(false, 40.01, 50)).toBe(true);
    expect(isFlexibleBranch(false, 60, 50)).toBe(true);
    expect(isFlexibleBranch(true, 60, 50)).toBe(false); // overhung: rigid
  });

  it("zeta2 is 1.5 x zeta1", () => {
    close(zeta2FromZeta1(0.08), 0.12, 1e-12);
    close(zeta2FromZeta1(0.01), 0.015, 1e-12);
    close(zeta2FromZeta1(0.15), 0.225, 1e-12);
  });

  it("modal factor: 1 at boundary, peak 1/(2 zeta) at Fn, phase flip above", () => {
    for (const zeta of [0.01, 0.08, 0.15]) {
      const atBoundary = modalFactor(0.8, zeta);
      close(atBoundary.getMag(), 1.0, 1e-12);
      close(angleDiff(atBoundary.getAng(), 0), 0, 1e-9);
    }
    const peak = modalFactor(1.0, 0.08);
    close(peak.getMag(), 6.25, 1e-9);
    close(angleDiff(peak.getAng(), 270), 0, 1e-9); // -90 degrees

    const above = modalFactor(2.0, 0.08);
    close(above.getMag(), 1.33, 0.01);
    close(angleDiff(above.getAng(), 186), 0, 1); // about -174 degrees

    // Lower zeta: taller peak, sharper phase transition.
    close(modalFactor(1.0, 0.02).getMag(), 25.0, 1e-9);
    expect(angleDiff(modalFactor(0.95, 0.02).getAng(), 0)).toBeLessThan(
      angleDiff(modalFactor(0.95, 0.08).getAng(), 0),
    );
  });

  it("boundary continuity: flexible output equals rigid output at 0.80 Fn1", () => {
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 30, 0.1, 0.5));
    rotor.addExcentricMass(new ExcentricMass(0.05, 200, 0.4, 0.5));
    const { fn1Hz } = naturalFrequencies(rotor.getTotalMass(), 50, 1.0);
    const omega = 2 * Math.PI * 0.8 * fn1Hz;
    rotor.updateBearingStiffness(0.5, omega);
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    for (const bearing of [1, 2]) {
      const rigid = rotor.getVibration(bearing, omega, 0.0);
      const flex = flexibleVibration(rotor, bearing, omega, 0.0, state);
      close(flex.getMag(), rigid.getMag(), 1e-9);
      close(angleDiff(flex.getAng(), rigid.getAng()), 0, 1e-6);
    }
  });

  it("mode 1 resonance: midspan mass, in-phase bearings, x6.25, -90 deg shift", () => {
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const { fn1Hz } = naturalFrequencies(rotor.getTotalMass(), 50, 1.0);
    const omega = 2 * Math.PI * fn1Hz;
    rotor.updateBearingStiffness(0.5, omega);
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    const rigid1 = rotor.getVibration(1, omega, 0.0);
    const flex1 = flexibleVibration(rotor, 1, omega, 0.0, state);
    const flex2 = flexibleVibration(rotor, 2, omega, 0.0, state);
    close(flex1.getMag() / rigid1.getMag(), 6.25, 1e-6);
    close(angleDiff(flex1.getAng(), rigid1.getAng() - 90), 0, 1e-6);
    close(angleDiff(flex1.getAng(), flex2.getAng()), 0, 1e-6); // in-phase
    close(flex1.getMag(), flex2.getMag(), 1e-9);
  });

  it("mode 2 resonance: couple masses, out-of-phase, peak from zeta2", () => {
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.0, 0.5));
    rotor.addExcentricMass(new ExcentricMass(0.1, 180, 0.5, 0.5));
    const { fn2Hz } = naturalFrequencies(rotor.getTotalMass(), 50, 1.0);
    const omega = 2 * Math.PI * fn2Hz;
    rotor.updateBearingStiffness(0.5, omega);
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    const rigid1 = rotor.getVibration(1, omega, 0.0);
    const flex1 = flexibleVibration(rotor, 1, omega, 0.0, state);
    const flex2 = flexibleVibration(rotor, 2, omega, 0.0, state);
    // zeta2 = 12%, peak = 1/(2*0.12) = 4.1667
    close(flex1.getMag() / rigid1.getMag(), 4.1667, 1e-4);
    close(angleDiff(flex1.getAng(), flex2.getAng()), 180, 1e-6);
  });

  it("flex amplitudes: arch at Fn1, S-shape at Fn2, zone ends at 1.20 Fn", () => {
    // Static unbalance at midspan: physically excites mode 2 almost
    // not at all, but the animation must still show the S-shape in
    // the Fn2 zone, with no mode-1 arch tail masking it.
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    const rigid = flexAmplitudes(rotor, 30, state);
    expect(rigid.mode1Amp).toBe(0);
    expect(rigid.mode2Amp).toBe(0);
    const atFn1 = flexAmplitudes(rotor, 50, state);
    expect(atFn1.mode1Amp).toBeGreaterThan(0.08);
    expect(atFn1.mode2Amp).toBe(0);
    const staticAtFn2 = flexAmplitudes(rotor, 90, state);
    expect(staticAtFn2.mode1Amp).toBe(0); // mode-1 zone ended at 60 Hz
    expect(staticAtFn2.mode2Amp).toBeGreaterThan(0.04);

    // A couple excites mode 2 physically, so its S-shape is larger
    // than the static case's visibility-floor shape.
    const couple = new RigidRotor();
    couple.addExcentricMass(new ExcentricMass(0.1, 0, 0.0, 0.5));
    couple.addExcentricMass(new ExcentricMass(0.1, 180, 0.5, 0.5));
    const atFn2 = flexAmplitudes(couple, 90, state);
    expect(atFn2.mode2Amp).toBeGreaterThan(staticAtFn2.mode2Amp);
    expect(atFn2.mode1Amp).toBe(0);

    // A corrected (cancelled) unbalance stops flexing altogether.
    const balanced = new RigidRotor();
    balanced.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    balanced.addExcentricMass(new ExcentricMass(0.1, 180, 0.25, 0.5));
    expect(flexAmplitudes(balanced, 50, state).mode1Amp).toBe(0);
    expect(flexAmplitudes(balanced, 90, state).mode2Amp).toBe(0);
  });

  it("resonance zone window: 0.80 Fn in, damping-aware upper edge out", () => {
    // Upper edge is the later of 1.20 Fn and the half-power edge
    // (1 + zeta) Fn; the second only wins above zeta = 20%.
    close(resonanceZoneUpperRatio(0.08), 1.2, 1e-12);
    close(resonanceZoneUpperRatio(0.12), 1.2, 1e-12);
    close(resonanceZoneUpperRatio(0.225), 1.225, 1e-12);
    expect(resonanceZoneWindow(0.8, 0.08)).toBe(0);
    close(resonanceZoneWindow(1.0, 0.08), 1.0, 1e-12);
    expect(resonanceZoneWindow(1.1, 0.08)).toBeGreaterThan(0);
    expect(resonanceZoneWindow(1.2, 0.08)).toBe(0);
    expect(resonanceZoneWindow(1.5, 0.08)).toBe(0);
    expect(resonanceZoneWindow(1.21, 0.225)).toBeGreaterThan(0);
    expect(resonanceZoneWindow(1.225, 0.225)).toBe(0);
  });

  it("flex amplitude ends after the resonance zone and phase flips", () => {
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    const at = (hz: number) => flexAmplitudes(rotor, hz, state);
    expect(at(40).mode1Amp).toBe(0); // 0.80 Fn1 boundary
    expect(at(50).mode1Amp).toBeGreaterThan(at(55).mode1Amp); // Fn vs 1.10 Fn
    expect(at(55).mode1Amp).toBeGreaterThan(0);
    expect(at(60).mode1Amp).toBe(0); // 1.20 Fn1: zone finished
    expect(at(100).mode1Amp).toBe(0);
    // Phase: near 0 below, about -90 at Fn, approaching -180 above.
    expect(angleDiff(at(45).mode1PhaseDeg, 0)).toBeLessThan(45);
    expect(angleDiff(at(50).mode1PhaseDeg, 270)).toBeLessThan(5);
    expect(angleDiff(at(100).mode1PhaseDeg, 180)).toBeLessThan(15);
  });

  it("two-plane influence-coefficient balancing works rigid and flexible", () => {
    // Simulate the real procedure: initial run, trial in plane 1, trial
    // in plane 2, solve 2x2 complex system, fit corrections, verify.
    type C = { re: number; im: number };
    const toC = (mag: number, angDeg: number): C => ({
      re: mag * Math.cos((angDeg * Math.PI) / 180),
      im: mag * Math.sin((angDeg * Math.PI) / 180),
    });
    const sub = (a: C, b: C): C => ({ re: a.re - b.re, im: a.im - b.im });
    const div = (a: C, b: C): C => {
      const d = b.re * b.re + b.im * b.im;
      return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
    };
    const mul = (a: C, b: C): C => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });

    for (const speedHz of [30, 45]) {
      // 30 Hz rigid branch, 45 Hz = 0.90 Fn1 flexible branch.
      const rotor = new RigidRotor();
      // Initial unbalance: static + couple mix (as balancing masses).
      rotor.addExcentricMass(new ExcentricMass(0.12, 40, 0.25, 0.5));
      rotor.addExcentricMass(new ExcentricMass(0.08, 220, 0.45, 0.5));
      const omega = speedHz * 2 * Math.PI;
      rotor.updateBearingStiffness(0.5, omega);
      const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
      const read = (): [C, C] => {
        const v1 = flexibleVibration(rotor, 1, omega, 0.0, state);
        const v2 = flexibleVibration(rotor, 2, omega, 0.0, state);
        // flexibleVibration equals rigid output in the rigid branch
        // only at the boundary; at 30 Hz use the rigid path directly.
        if (speedHz <= 40) {
          const r1 = rotor.getVibration(1, omega, 0.0);
          const r2 = rotor.getVibration(2, omega, 0.0);
          return [toC(r1.getMag(), r1.getAng()), toC(r2.getMag(), r2.getAng())];
        }
        return [toC(v1.getMag(), v1.getAng()), toC(v2.getMag(), v2.getAng())];
      };
      const initial = read();
      const trial = 0.1; // kg at radius 0.5, angle 0
      rotor.addExcentricMass(new ExcentricMass(trial, 0, 0.05, 0.5));
      const afterT1 = read();
      rotor.removeExcentricMass(rotor.getBalancingMassList().length - 1);
      rotor.addExcentricMass(new ExcentricMass(trial, 0, 0.45, 0.5));
      const afterT2 = read();
      rotor.removeExcentricMass(rotor.getBalancingMassList().length - 1);
      // Influence coefficients per unit trial unbalance (kg at r=0.5).
      const a11 = div(sub(afterT1[0], initial[0]), { re: trial, im: 0 });
      const a21 = div(sub(afterT1[1], initial[1]), { re: trial, im: 0 });
      const a12 = div(sub(afterT2[0], initial[0]), { re: trial, im: 0 });
      const a22 = div(sub(afterT2[1], initial[1]), { re: trial, im: 0 });
      const det = sub(mul(a11, a22), mul(a12, a21));
      const negInit: [C, C] = [
        { re: -initial[0].re, im: -initial[0].im },
        { re: -initial[1].re, im: -initial[1].im },
      ];
      const corr1 = div(sub(mul(negInit[0], a22), mul(a12, negInit[1])), det);
      const corr2 = div(sub(mul(a11, negInit[1]), mul(negInit[0], a21)), det);
      for (const [corr, axial] of [
        [corr1, 0.05],
        [corr2, 0.45],
      ] as const) {
        const mass = Math.sqrt(corr.re ** 2 + corr.im ** 2);
        const ang = (Math.atan2(corr.im, corr.re) * 180) / Math.PI;
        rotor.addExcentricMass(new ExcentricMass(mass, ang, axial, 0.5));
      }
      const residual = read();
      const initMag = Math.max(
        Math.sqrt(initial[0].re ** 2 + initial[0].im ** 2),
        Math.sqrt(initial[1].re ** 2 + initial[1].im ** 2),
      );
      const resMag = Math.max(
        Math.sqrt(residual[0].re ** 2 + residual[0].im ** 2),
        Math.sqrt(residual[1].re ** 2 + residual[1].im ** 2),
      );
      expect(resMag / initMag).toBeLessThan(0.01);
    }
  });

  it("UI wiring: zeta slider Low/High, Mass/Fn toggle, help, speed spinner", () => {
    const app = readFileSync(
      new URL("../client/BalSimApp.tsx", import.meta.url),
      "utf8",
    );
    const help = readFileSync(
      new URL("../components/HelpDialog.tsx", import.meta.url),
      "utf8",
    );
    expect(app.includes("<span>Low</span>")).toBe(true);
    expect(app.includes("<span>High</span>")).toBe(true);
    expect(app.includes("Show system properties")).toBe(true);
    // Both display toggles sit in the tab row, outside the diagram,
    // and the system-properties line is centred inside the diagram.
    expect(app.indexOf("balsim-tab-toggles")).toBeGreaterThan(
      app.indexOf("balsim-tabs"),
    );
    expect(app.includes("abs(10, 243, 630, 15)")).toBe(true);
    expect(app.includes("balsim-help-button")).toBe(true);
    expect(app.includes("changeBalanceSpeed")).toBe(true);
    // Speed spinner is a live setpoint, usable while running.
    expect(app.includes("ramps to the new speed in real time")).toBe(true);
    expect(app.includes("Stop the rotor to change speed")).toBe(false);
    // Default measure is Displacement in μm pk-pk.
    expect(app.includes("const DEFAULT_VIB_TYPE = 1")).toBe(true);
    expect(app.includes("1: 1, // Displacement: μm pk-pk")).toBe(true);
    expect(app.includes("Fn1 ")).toBe(true);
    expect(help.includes("Single-plane balancing")).toBe(true);
    expect(help.includes("Two-plane rigid balancing")).toBe(true);
    expect(help.includes("Modal (flexible) balancing")).toBe(true);
  });
});
