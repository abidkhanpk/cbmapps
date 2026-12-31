// Port of balsim.RigidRotor (decompiled RigidRotor.java): geometry,
// clamping, rotor mass, initial unbalance generation, bearing stiffness
// and the vibration model. The RotorSketch inner class is ported in
// components/RotorSketch.tsx; its constants and colours live here, as in
// the original class.
import { Complex } from "./Complex";
import { ExcentricMass } from "./ExcentricMass";
import { JavaRandom } from "./JavaRandom";

export class RigidRotor {
  // Sketch constants (RigidRotor SK_* fields)
  static SK_BEARING_SIZE = 0.3;
  static SK_PEDESTAL_WIDTH = 0.4;
  static SK_PEDESTAL_HEIGHT = 0.45;
  static SK_SHAFT_RADIUS = 0.08;
  static SK_MIN_BEARING_ROTOR_CLEARANCE = 0.1;
  static SK_PLOTS_SEPARATION = 0.5;
  static SK_ROTOR_SEGMENTS = 8;

  // Sketch colours (RigidRotor SK_*_COLOR fields, java.awt.Color RGB)
  static SK_BG_COLOR = "rgb(255,255,255)";
  static SK_SHAFT_COLOR = "rgb(123,123,132)";
  static SK_BEARING_COLOR = "rgb(123,123,200)";
  static SK_PEDESTAL_COLOR = "rgb(123,200,132)";
  static SK_ROTOR_COLOR = "rgb(169,159,142)";
  static SK_SEPARATION_LINE_COLOR = "rgb(0,0,0)";
  static SK_MASS_COLOR = "rgb(100,100,100)";
  static SK_SELECTED_MASS_COLOR = "rgb(255,64,64)";
  static SK_LINE_COLOR = "rgb(64,64,64)";
  static SK_DIM_LINE_COLOR = "rgb(20,20,20)";
  static SK_SENSOR_COLOR = "rgb(164,164,164)";

  private IsOverHungFlag = false;

  private Radius: number;
  static MIN_RADIUS = 0.2;
  static MAX_RADIUS = 1.5;
  static DEFAULT_RADIUS = 0.5;

  private Width: number;
  static MIN_WIDTH = 0.1;
  static MAX_WIDTH = 4.0;
  static DEFAULT_WIDTH = 0.5;

  private BearingSeparation: number;
  static MAX_BEARING_SEPARATION =
    2.0 * RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE + RigidRotor.MAX_WIDTH;
  static MIN_BEARING_SEPARATION =
    2.0 * RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE + RigidRotor.MIN_WIDTH;
  static DEFAULT_BEARING_SEPARATION = 1.0;

  private AxialStart: number;
  static MIN_AXIAL_START = RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
  static MAX_AXIAL_START = Math.ceil(
    RigidRotor.MAX_BEARING_SEPARATION +
      RigidRotor.SK_PEDESTAL_WIDTH +
      RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE,
  );
  static DEFAULT_AXIAL_START = 0.25;

  private Bearing1Z: Complex;
  private Bearing2Z: Complex;
  private totalMass = 0;
  private static Density = 8000.0;
  private UnbalanceMass1: ExcentricMass;
  private UnbalanceMass2: ExcentricMass;
  private RandomGenerator: JavaRandom;
  // DefaultListModel<ExcentricMass> in the original
  private BalancingMassList: ExcentricMass[] = [];
  private static MAX_MASSES = 100;

  constructor() {
    this.Radius = RigidRotor.DEFAULT_RADIUS;
    this.Width = RigidRotor.DEFAULT_WIDTH;
    this.BearingSeparation = RigidRotor.DEFAULT_BEARING_SEPARATION;
    this.AxialStart = RigidRotor.DEFAULT_AXIAL_START;
    this.RandomGenerator = new JavaRandom();
    this.updatetotalMass();
    this.UnbalanceMass1 = new ExcentricMass();
    this.UnbalanceMass2 = new ExcentricMass();
    this.Bearing1Z = new Complex(1000000.0, 0.0);
    this.Bearing2Z = new Complex(1000000.0, 0.0);
  }

  isOverHung(): boolean {
    return this.IsOverHungFlag;
  }

  getWidth(): number {
    return this.Width;
  }

  getRadius(): number {
    return this.Radius;
  }

  getBearingSeparation(): number {
    return this.BearingSeparation;
  }

  getAxialPosition(): number {
    return this.AxialStart;
  }

  // RigidRotor.setOverHung
  setOverHung(overh: boolean): void {
    if (overh && !this.IsOverHungFlag) {
      this.IsOverHungFlag = true;
      this.setAxialPosition(
        this.BearingSeparation +
          RigidRotor.SK_BEARING_SIZE +
          2.0 * RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE,
      );
    } else if (!overh && this.IsOverHungFlag) {
      this.IsOverHungFlag = false;
      if (
        this.BearingSeparation <
        this.Width + 2.0 * RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE
      ) {
        this.setAxialPosition(0.0);
        this.setBearingSeparation(
          this.Width + 2.0 * RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE,
        );
      } else {
        this.setAxialPosition((this.BearingSeparation - this.Width) / 2.0);
      }
    }
  }

  // RigidRotor.setRadius (original also prints proposed/final radius)
  setRadius(newR: number): number {
    newR = Math.max(RigidRotor.MIN_RADIUS, newR);
    newR = Math.min(RigidRotor.MAX_RADIUS, newR);
    this.Radius = newR;
    this.updatetotalMass();
    return newR;
  }

  // RigidRotor.setWidth
  setWidth(newW: number): number {
    if (
      !this.isOverHung() &&
      this.AxialStart + newW >
        this.BearingSeparation - RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE
    ) {
      newW =
        this.BearingSeparation -
        this.AxialStart -
        RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
    }
    newW = Math.max(RigidRotor.MIN_WIDTH, newW);
    newW = Math.min(RigidRotor.MAX_WIDTH, newW);
    this.Width = newW;
    this.updatetotalMass();
    return newW;
  }

  // RigidRotor.setBearingSeparation
  setBearingSeparation(newS: number): number {
    if (this.isOverHung()) {
      if (
        newS +
          RigidRotor.SK_PEDESTAL_WIDTH +
          RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE >
        this.AxialStart
      ) {
        newS =
          this.AxialStart -
          RigidRotor.SK_PEDESTAL_WIDTH -
          RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
      }
    } else if (
      newS <
      this.AxialStart + this.Width + RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE
    ) {
      newS =
        this.AxialStart + this.Width + RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
    }
    newS = Math.max(RigidRotor.MIN_BEARING_SEPARATION, newS);
    newS = Math.min(RigidRotor.MAX_BEARING_SEPARATION, newS);
    this.BearingSeparation = newS;
    this.updatetotalMass();
    return newS;
  }

  // RigidRotor.setAxialPosition
  setAxialPosition(newA: number): number {
    if (this.isOverHung()) {
      if (
        newA <
        this.BearingSeparation +
          RigidRotor.SK_PEDESTAL_WIDTH +
          RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE
      ) {
        newA =
          this.BearingSeparation +
          RigidRotor.SK_PEDESTAL_WIDTH +
          RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
      }
    } else if (
      newA + this.Width + RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE >
      this.BearingSeparation
    ) {
      newA =
        this.BearingSeparation -
        this.Width -
        RigidRotor.SK_MIN_BEARING_ROTOR_CLEARANCE;
    }
    newA = Math.max(RigidRotor.MIN_AXIAL_START, newA);
    newA = Math.min(RigidRotor.MAX_AXIAL_START, newA);
    this.AxialStart = newA;
    this.updatetotalMass();
    return newA;
  }

  // RigidRotor.updatetotalMass (exact formula incl. its fudge factors)
  private updatetotalMass(): void {
    const pads = 8;
    const area =
      pads * this.Radius * this.Width +
      Math.PI * 2 * (this.Radius * this.Radius);
    const thick =
      0.005 +
      ((this.Radius - RigidRotor.MIN_RADIUS) * 0.015) /
        (RigidRotor.MAX_RADIUS - RigidRotor.MIN_RADIUS);
    this.totalMass = area * thick * RigidRotor.Density;
  }

  getTotalMass(): number {
    return this.totalMass;
  }

  // RigidRotor.addExcentricMass
  addExcentricMass(m: ExcentricMass): void {
    if (this.BalancingMassList.length >= RigidRotor.MAX_MASSES) {
      console.log("Mass not added");
    } else {
      this.BalancingMassList.push(m);
    }
  }

  // RigidRotor.removeExcentricMass
  removeExcentricMass(index: number): void {
    if (
      this.BalancingMassList.length > 0 &&
      index >= 0 &&
      index < this.BalancingMassList.length
    ) {
      this.BalancingMassList.splice(index, 1);
    } else {
      console.log("Mass not removed");
    }
  }

  getBalancingMassList(): ExcentricMass[] {
    return this.BalancingMassList;
  }

  // RigidRotor.updateInitialUnbalance: G16 grade, static (type 0) one mass
  // at mid-width, dynamic two masses at the rotor faces at 0.75 scale.
  updateInitialUnbalance(unbalanceType: number, opSpeed: number): void {
    const extent = 0.2;
    const Gx = 0.016;
    let meanMass = (Gx * this.totalMass) / (this.Radius * opSpeed);
    if (unbalanceType === 0) {
      this.UnbalanceMass1.setAxialPosition(this.Width / 2.0);
      this.UnbalanceMass1.setRadius(this.Radius);
      this.UnbalanceMass1.setAngle(this.RandomGenerator.nextDouble() * 360.0);
      this.UnbalanceMass1.setMass(
        this.RandomGenerator.nextGaussian() * meanMass * extent + meanMass * 1.2,
      );
      // Original leaves UnbalanceMass2 untouched for static unbalance; it
      // starts zero-mass and is only ever set by a dynamic generation.
    } else {
      meanMass *= 0.75;
      this.UnbalanceMass1.setAxialPosition(0.0);
      this.UnbalanceMass1.setRadius(this.Radius);
      this.UnbalanceMass1.setAngle(this.RandomGenerator.nextDouble() * 360.0);
      this.UnbalanceMass1.setMass(
        this.RandomGenerator.nextGaussian() * meanMass * extent + meanMass * 1.2,
      );
      this.UnbalanceMass2.setAxialPosition(this.Width);
      this.UnbalanceMass2.setRadius(this.Radius);
      this.UnbalanceMass2.setAngle(this.RandomGenerator.nextDouble() * 360.0);
      this.UnbalanceMass2.setMass(
        this.RandomGenerator.nextGaussian() * meanMass * extent + meanMass * 1.2,
      );
    }
  }

  // RigidRotor.updateBearingStiffness: impedance magnitude interpolates
  // 0.5*M*omega^2 (soft, level 0) to 1.0*M*omega^2 (rigid, level 1),
  // angle interpolates 70 degrees (soft) to 10 degrees (rigid).
  updateBearingStiffness(stiffnessLevel: number, opSpeed: number): void {
    const maxMag = this.totalMass * opSpeed * opSpeed;
    const minMag = 0.5 * this.totalMass * opSpeed * opSpeed;
    const maxAng = 10.0;
    const minAng = 70.0;
    this.Bearing1Z.setMag(minMag + stiffnessLevel * (maxMag - minMag));
    this.Bearing1Z.setAng(minAng + stiffnessLevel * (maxAng - minAng));
    this.Bearing2Z.setMag(minMag + stiffnessLevel * (maxMag - minMag));
    this.Bearing2Z.setAng(minAng + stiffnessLevel * (maxAng - minAng));
  }

  // RigidRotor.getVibration: sum of force components divided by bearing
  // impedance, plus Gaussian measurement noise (sigma = noiseFactor/10 of
  // magnitude, random phase). noiseFactor 0.5 live, 0 for the report.
  getVibration(bearingNo: number, opSpeed: number, noiseFactor: number): Complex {
    const force = new Complex();
    force.addTo(this.getForceComponent(bearingNo, opSpeed, this.UnbalanceMass1));
    force.addTo(this.getForceComponent(bearingNo, opSpeed, this.UnbalanceMass2));
    for (let index = 0; index < this.BalancingMassList.length; index++) {
      force.addTo(
        this.getForceComponent(bearingNo, opSpeed, this.BalancingMassList[index]),
      );
    }
    const vib = force;
    if (bearingNo === 1) {
      vib.divideBy(this.Bearing1Z);
    } else {
      vib.divideBy(this.Bearing2Z);
    }
    const noise = new Complex(
      (this.RandomGenerator.nextGaussian() * noiseFactor * vib.getMag()) / 10.0,
      this.RandomGenerator.nextDouble() * 360.0,
    );
    vib.addTo(noise);
    return vib;
  }

  // Accessors for the flexible-rotor branch (lib/flexibleRotor.ts).
  // getVibration above is the exact original rigid path and is not
  // modified; these only expose its inputs so the flexible branch can
  // apply modal factors to the same force phasors and impedance.
  getBearingForce(bearingNo: number, opSpeed: number): Complex {
    const force = new Complex();
    force.addTo(this.getForceComponent(bearingNo, opSpeed, this.UnbalanceMass1));
    force.addTo(this.getForceComponent(bearingNo, opSpeed, this.UnbalanceMass2));
    for (let index = 0; index < this.BalancingMassList.length; index++) {
      force.addTo(
        this.getForceComponent(bearingNo, opSpeed, this.BalancingMassList[index]),
      );
    }
    return force;
  }

  // Sum of the individual excentric-force magnitudes (initial
  // unbalance plus balancing masses), before phasor cancellation.
  // Used only to scale the flexing animation by how much residual
  // unbalance remains; it does not affect any reading.
  getExcentricForceMagnitude(opSpeed: number): number {
    const masses = [
      this.UnbalanceMass1,
      this.UnbalanceMass2,
      ...this.BalancingMassList,
    ];
    return masses.reduce(
      (sum, m) => sum + m.getMass() * m.getRadius() * opSpeed * opSpeed,
      0,
    );
  }

  getBearingImpedance(bearingNo: number): Complex {
    const z = bearingNo === 1 ? this.Bearing1Z : this.Bearing2Z;
    return new Complex(z.getMag(), z.getAng());
  }

  // Same measurement-noise model and random-draw order as getVibration.
  applyMeasurementNoise(vib: Complex, noiseFactor: number): Complex {
    const noise = new Complex(
      (this.RandomGenerator.nextGaussian() * noiseFactor * vib.getMag()) / 10.0,
      this.RandomGenerator.nextDouble() * 360.0,
    );
    vib.addTo(noise);
    return vib;
  }

  // RigidRotor.getForceComponent: F = m * r * omega^2 phasor, split
  // between bearings by the lever rule on axial position.
  private getForceComponent(
    bearingNo: number,
    opSpeed: number,
    mass: ExcentricMass,
  ): Complex {
    let force = new Complex(mass.getMass(), mass.getAngle());
    force.multiplyBy(opSpeed * opSpeed);
    force.multiplyBy(mass.getRadius());
    if (bearingNo === 1) {
      force.multiplyBy(
        1.0 - (this.AxialStart + mass.getAxialPosition()) / this.BearingSeparation,
      );
    } else if (bearingNo === 2) {
      force.multiplyBy(
        (this.AxialStart + mass.getAxialPosition()) / this.BearingSeparation,
      );
    } else {
      force = new Complex();
    }
    return force;
  }
}
