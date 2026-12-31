import { describe, expect, it } from "vitest";
import { RigidRotor } from "../lib/RigidRotor";
import { ExcentricMass } from "../lib/ExcentricMass";
import {
  overhungFlexAmplitude,
  overhungFrequencies,
  overhungVibration,
} from "../lib/overhungRotor";

describe("overhung flexible model", () => {
  const state = { overhung: true, mountStiffnessSlider: 50, zeta1: 0.08 };
  const makeRotor = () => {
    const rotor = new RigidRotor();
    rotor.setOverHung(true);
    return rotor;
  };

  it("default overhung Fn1 is 40 Hz, no tilt critical for thin disc", () => {
    const { fn1Hz, fnTiltHz } = overhungFrequencies(makeRotor(), 50);
    expect(Math.abs(fn1Hz - 40)).toBeLessThan(0.5);
    expect(fnTiltHz).toBeNull();
  });

  it("geometry moves Fn1 in the right directions", () => {
    const rotor = makeRotor();
    const base = overhungFrequencies(rotor, 50).fn1Hz;
    expect(overhungFrequencies(rotor, 0).fn1Hz).toBeLessThan(base);
    expect(overhungFrequencies(rotor, 100).fn1Hz).toBeGreaterThan(base);
    rotor.setRadius(1.0);
    expect(overhungFrequencies(rotor, 50).fn1Hz).toBeLessThan(base);
  });

  it("peak and phase flip through Fn1, lever ratio preserved", () => {
    const rotor = makeRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const read = (hz: number) => {
      const omega = hz * 2 * Math.PI;
      rotor.updateBearingStiffness(0.5, omega);
      return [
        overhungVibration(rotor, 1, omega, 0.0, state),
        overhungVibration(rotor, 2, omega, 0.0, state),
      ] as const;
    };
    const [l40, r40] = read(40);
    const [l80] = read(80);
    expect(l40.getMag()).toBeGreaterThan(l80.getMag() * 2);
    // Near bearing larger than far, roughly out of phase.
    expect(r40.getMag()).toBeGreaterThan(l40.getMag());
    const phaseDiff = Math.abs(((l40.getAng() - r40.getAng()) % 360 + 360) % 360);
    expect(Math.abs(phaseDiff - 180)).toBeLessThan(30);
  });

  it("flex amplitude zero below 0.80 Fn1, ends at 1.20 Fn1", () => {
    const rotor = makeRotor();
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    expect(overhungFlexAmplitude(rotor, 30, state).amp).toBe(0);
    const peak = overhungFlexAmplitude(rotor, 40, state).amp;
    expect(peak).toBeGreaterThan(0.05);
    expect(overhungFlexAmplitude(rotor, 44, state).amp).toBeGreaterThan(0);
    expect(overhungFlexAmplitude(rotor, 48, state).amp).toBe(0); // 1.20 Fn1
    expect(overhungFlexAmplitude(rotor, 80, state).amp).toBe(0);
  });
});
