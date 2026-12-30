// Port of balsim.ExcentricMass (decompiled ExcentricMass.java), including
// the static display-unit state set from BalSim.changeLengthUnits /
// changeMassUnits.
import { noDecimalFormat, oneDecimalFormat } from "./DecimalFormat";

export class ExcentricMass {
  private Mass: number;
  private AxialPosition: number;
  private Radius: number;
  private Angle: number;

  private static massFactor = 1000.0;
  private static lengthFactor = 100.0;
  private static massUnits = "g";
  private static lengthUnits = "cm";

  static setMassUnits(newU: string, newF: number): void {
    ExcentricMass.massUnits = newU;
    ExcentricMass.massFactor = newF;
  }

  static setLengthUnits(newU: string, newF: number): void {
    ExcentricMass.lengthUnits = newU;
    ExcentricMass.lengthFactor = newF;
  }

  static getMassUnits(): string {
    return ExcentricMass.massUnits;
  }

  static getLengthUnits(): string {
    return ExcentricMass.lengthUnits;
  }

  static getMassFactor(): number {
    return ExcentricMass.massFactor;
  }

  static getLengthFactor(): number {
    return ExcentricMass.lengthFactor;
  }

  constructor(newM = 0.0, newAng = 0.0, newX = 0.0, newR = 0.0) {
    this.Mass = newM;
    this.AxialPosition = newX;
    this.Radius = newR;
    this.Angle = newAng;
  }

  // ExcentricMass(ExcentricMass m) copy constructor
  static copy(m: ExcentricMass): ExcentricMass {
    return new ExcentricMass(m.Mass, m.Angle, m.AxialPosition, m.Radius);
  }

  setMass(newMass: number): void {
    if (newMass < 0.0) newMass = 0.0;
    this.Mass = newMass;
  }

  setAxialPosition(newX: number): void {
    if (newX < 0.0) newX = 0.0;
    this.AxialPosition = newX;
  }

  setRadius(newR: number): void {
    if (newR < 0.0) newR = 0.0;
    this.Radius = newR;
  }

  setAngle(newAng: number): void {
    this.Angle = ((newAng % 360.0) + 360.0) % 360.0;
  }

  getMass(): number {
    return this.Mass;
  }

  getAxialPosition(): number {
    return this.AxialPosition;
  }

  getRadius(): number {
    return this.Radius;
  }

  getAngle(): number {
    return this.Angle;
  }

  toString(): string {
    return (
      oneDecimalFormat(this.Mass * ExcentricMass.massFactor) +
      " " +
      ExcentricMass.massUnits +
      " @ " +
      noDecimalFormat(this.Angle) +
      "°" +
      ", Ax.pos=" +
      noDecimalFormat(this.AxialPosition * ExcentricMass.lengthFactor) +
      " " +
      ExcentricMass.lengthUnits +
      ", " +
      "r=" +
      noDecimalFormat(this.Radius * ExcentricMass.lengthFactor) +
      " " +
      ExcentricMass.lengthUnits
    );
  }
}
