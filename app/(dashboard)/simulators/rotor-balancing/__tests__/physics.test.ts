// Hand-computed checks of the ported physics against the Java formulas.
// Expected values computed independently from RigidRotor.java arithmetic.
// Converted from the standalone port's scripts/test-physics.ts; every
// check and expected value is unchanged.
import { describe, expect, it } from "vitest";
import { RigidRotor } from "../lib/RigidRotor";
import { ExcentricMass } from "../lib/ExcentricMass";
import { Complex } from "../lib/Complex";
import { JavaRandom } from "../lib/JavaRandom";

function check(name: string, actual: number, expected: number, tol = 1e-9) {
  expect(
    Math.abs(actual - expected),
    `${name}: actual=${actual} expected=${expected}`,
  ).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(expected)));
}

describe("BalSim physics (ported from RigidRotor.java)", () => {
  it("matches the Java formulas", () => {
    // Default geometry R=0.5 W=0.5: area=8*0.25+2*pi*0.25, thick as in
    // updatetotalMass, mass = area*thick*8000.
    const rotor = new RigidRotor();
    check("totalMass default (kg)", rotor.getTotalMass(), 241.71544365996223, 1e-12);

    // Clamping: setRadius beyond max, setWidth limited by bearing separation.
    check("setRadius clamp max", rotor.setRadius(99), 1.5);
    check("setRadius back", rotor.setRadius(0.5), 0.5);
    check("setWidth clamp by separation", rotor.setWidth(4.0), 0.65);
    check("setWidth back", rotor.setWidth(0.5), 0.5);

    // Vibration: 1800 rpm, stiffness level 0.5, one 100 g balancing mass at
    // angle 0, axial 0.25 (mid-width), radius 0.5. No initial unbalance set,
    // so only this mass contributes. Lever factor both bearings = 0.5.
    // F = 0.1*0.5*omega^2*0.5, Z = 0.75*M*omega^2 at 40 degrees.
    const omega = (1800 * 2 * Math.PI) / 60;
    rotor.updateBearingStiffness(0.5, omega);
    rotor.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const vib1 = rotor.getVibration(1, omega, 0.0);
    const vib2 = rotor.getVibration(2, omega, 0.0);
    check("bearing1 displacement mag (m)", vib1.getMag(), 0.00013790320067519408, 1e-12);
    check("bearing1 displacement angle (deg)", vib1.getAng(), 320.0, 1e-12);
    check("bearing2 displacement mag (m)", vib2.getMag(), 0.00013790320067519408, 1e-12);
    check("bearing2 displacement angle (deg)", vib2.getAng(), 320.0, 1e-12);

    // Velocity conversion as in UpdateVibrationData: *omega, +90 deg,
    // mm/s rms factor 1000/sqrt(2). Phase 320+90=50 deg.
    const vel = Complex.multiply(vib1, omega);
    vel.setAng(vel.getAng() + 90.0);
    vel.multiplyBy(1000.0 / Math.sqrt(2.0));
    check("velocity mm/s rms", vel.getMag(), 18.38063332191747, 1e-12);
    check("velocity phase (deg)", vel.getAng(), 50.0, 1e-12);
    console.log("velocity toString:", vel.toString());

    // Overhung lever sign: mass beyond right bearing flips left phase by 180.
    const oh = new RigidRotor();
    oh.setOverHung(true);
    oh.updateBearingStiffness(0.5, omega);
    oh.addExcentricMass(new ExcentricMass(0.1, 0, 0.25, 0.5));
    const ohVib1 = oh.getVibration(1, omega, 0.0);
    const ohVib2 = oh.getVibration(2, omega, 0.0);
    console.log(
      `overhung: axialStart=${oh.getAxialPosition()} left=${ohVib1.toString()} right=${ohVib2.toString()}`,
    );
    check(
      "overhung left/right phase difference (deg)",
      Math.abs(((ohVib1.getAng() - ohVib2.getAng() + 540) % 360) - 180),
      180,
      1e-9,
    );

    // ExcentricMass display format (default g/cm units)
    console.log(
      "mass toString:",
      new ExcentricMass(0.1, 45, 0.25, 0.5).toString(),
    );

    // java.util.Random regression checks. Expected values are the exact
    // outputs of the Java algorithm for these seeds (nextDouble uses
    // ((next(26) << 27) + next(27)) / 2^53; a 2^26 multiplier here once
    // halved every value and must not regress).
    check(
      "JavaRandom(42).nextDouble()",
      new JavaRandom(42).nextDouble(),
      0.7275636800328681,
      1e-15,
    );
    check(
      "JavaRandom(0).nextDouble()",
      new JavaRandom(0).nextDouble(),
      0.730967787376657,
      1e-15,
    );
    {
      const rng = new JavaRandom(12345);
      let inRange = true;
      let sum = 0;
      for (let i = 0; i < 10000; i++) {
        const v = rng.nextDouble();
        if (!(v >= 0 && v < 1)) inRange = false;
        sum += v;
      }
      console.log(
        `${inRange ? "PASS" : "FAIL"} JavaRandom nextDouble range [0,1) over 10000 draws`,
      );
      expect(inRange).toBe(true);
      check("JavaRandom nextDouble mean ~0.5", sum / 10000, 0.5, 0.02);
    }
    {
      const rng = new JavaRandom(42);
      check("JavaRandom(42).nextGaussian() #1", rng.nextGaussian(), 1.141905315473055, 1e-12);
      check("JavaRandom(42).nextGaussian() #2 (cached)", rng.nextGaussian(), 0.919407948982788, 1e-12);
      const g = new JavaRandom(7);
      let positives = 0;
      let negatives = 0;
      let sum = 0;
      let sumSq = 0;
      const n = 10000;
      for (let i = 0; i < n; i++) {
        const v = g.nextGaussian();
        if (v > 0) positives++;
        else if (v < 0) negatives++;
        sum += v;
        sumSq += v * v;
      }
      const signsOk = positives > n * 0.4 && negatives > n * 0.4;
      console.log(
        `${signsOk ? "PASS" : "FAIL"} JavaRandom nextGaussian signs: +${positives} -${negatives} of ${n}`,
      );
      expect(signsOk).toBe(true);
      check("JavaRandom nextGaussian mean ~0", sum / n, 0, 0.05);
      check("JavaRandom nextGaussian stddev ~1", Math.sqrt(sumSq / n - (sum / n) ** 2), 1, 0.05);
    }
  });
});
