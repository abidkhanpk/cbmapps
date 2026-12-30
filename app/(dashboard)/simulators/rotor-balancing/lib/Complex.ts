// Port of balsim.Complex (decompiled Complex.java): polar-form complex
// number, magnitude >= 0, angle in degrees normalised to [0, 360).
import { noDecimalFormat, twoDecimalFormat } from "./DecimalFormat";

export class Complex {
  private Magnitude: number;
  private Angle: number;

  constructor(newMag = 0.0, newAng = 0.0) {
    this.Magnitude = 0.0;
    this.Angle = 0.0;
    if (arguments.length > 0) {
      this.setAng(newAng);
      this.setMag(newMag);
    }
  }

  getMag(): number {
    return this.Magnitude;
  }

  getAng(): number {
    return this.Angle;
  }

  setMag(newMag: number): void {
    this.Magnitude = Math.abs(newMag);
    if (newMag < 0.0) {
      this.setAng(this.Angle + 180.0);
    }
  }

  setAng(newAng: number): void {
    this.Angle = ((newAng % 360.0) + 360.0) % 360.0;
  }

  static multiply(c1: Complex, scalar: number): Complex {
    return new Complex(scalar * c1.getMag(), c1.getAng());
  }

  multiplyBy(scalar: number): void;
  multiplyBy(c2: Complex): void;
  multiplyBy(arg: number | Complex): void {
    if (typeof arg === "number") {
      this.setMag(this.getMag() * arg);
    } else {
      this.setAng(this.getAng() + arg.getAng());
      this.setMag(this.getMag() * arg.getMag());
    }
  }

  divideBy(c2: Complex): void {
    this.setAng(this.getAng() - c2.getAng());
    this.setMag(this.getMag() / c2.getMag());
  }

  addTo(c2: Complex): void {
    const real1 = this.Magnitude * Math.cos((this.Angle * Math.PI) / 180.0);
    const imag1 = this.Magnitude * Math.sin((this.Angle * Math.PI) / 180.0);
    const real2 = c2.getMag() * Math.cos((c2.getAng() * Math.PI) / 180.0);
    const imag2 = c2.getMag() * Math.sin((c2.getAng() * Math.PI) / 180.0);
    const newReal = real1 + real2;
    const newImag = imag1 + imag2;
    this.setMag(Math.sqrt(newReal * newReal + newImag * newImag));
    this.setAng((Math.atan2(newImag, newReal) * 180.0) / Math.PI);
  }

  toString(): string {
    // DecimalFormat("0.0#") + " @ " + DecimalFormat("0") + degree sign
    return twoDecimalFormat(this.Magnitude) + " @ " + noDecimalFormat(this.Angle) + "°";
  }
}
