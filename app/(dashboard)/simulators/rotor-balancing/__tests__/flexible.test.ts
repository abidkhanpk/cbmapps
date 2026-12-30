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
  it("calibration: default rotor, slider 50 gives Fn1 50 Hz, Fn2 72 Hz", () => {
    const rotor = new RigidRotor();
    const { fn1Hz, fn2Hz } = naturalFrequencies(
      rotor.getTotalMass(),
      50,
      rotor.getBearingSeparation(),
    );
    close(fn1Hz, 50.0, 1e-9);
    close(fn2Hz, 72.0, 1e-9);
  });

  it("soft mount lowers Fn1; larger rotor brings both modes below 40 Hz", () => {
    const rotor = new RigidRotor();
    const soft = naturalFrequencies(rotor.getTotalMass(), 0, 1.0);
    close(soft.fn1Hz, 22.3607, 1e-4);
    close(soft.fn2Hz, 56.42, 1e-3);

    rotor.setRadius(1.0);
    const big = naturalFrequencies(rotor.getTotalMass(), 50, 1.0);
    close(big.fn1Hz, 22.7, 0.01);
    close(big.fn2Hz, 32.7, 0.01);
    expect(big.fn1Hz).toBeLessThan(40);
    expect(big.fn2Hz).toBeLessThan(40);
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

  it("flex amplitudes: zero rigid, arch at Fn1, S-mode weight from couple", () => {
    const rotor = new RigidRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const state = { overhung: false, mountStiffnessSlider: 50, zeta1: 0.08 };
    const rigid = flexAmplitudes(rotor, 30, state);
    expect(rigid.mode1Amp).toBe(0);
    const atFn1 = flexAmplitudes(rotor, 50, state);
    expect(atFn1.mode1Amp).toBeGreaterThan(0.1);
    expect(atFn1.mode2Amp).toBeLessThan(atFn1.mode1Amp * 0.2);

    const couple = new RigidRotor();
    couple.addExcentricMass(new ExcentricMass(0.1, 0, 0.0, 0.5));
    couple.addExcentricMass(new ExcentricMass(0.1, 180, 0.5, 0.5));
    const atFn2 = flexAmplitudes(couple, 72, state);
    expect(atFn2.mode2Amp).toBeGreaterThan(0.05);
    expect(atFn2.mode1Amp).toBeLessThan(atFn2.mode2Amp * 0.2);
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
    expect(app.includes("balsim-help-button")).toBe(true);
    expect(app.includes("changeBalanceSpeed")).toBe(true);
    expect(app.includes("Fn1 ")).toBe(true);
    expect(help.includes("Single-plane balancing")).toBe(true);
    expect(help.includes("Two-plane rigid balancing")).toBe(true);
    expect(help.includes("Modal (flexible) balancing")).toBe(true);
  });
});
