// Port of BalSim$UpdateVibrationDataClass (decompiled
// BalSim$UpdateVibrationDataClass.java): converts bearing displacement to
// the selected velocity/displacement units, sets the Left/Right label text
// and ISO zone background colour, and builds the report strings.
// Java Color.RED/ORANGE/YELLOW/GREEN/WHITE are the AWT named colours.
import { Complex } from "./Complex";
import type { RigidRotor } from "./RigidRotor";
import {
  flexibleVibration,
  isFlexibleBranch,
  naturalFrequencies,
  rotorCentreU,
  type FlexibleState,
} from "./flexibleRotor";
import { overhungFrequencies, overhungVibration } from "./overhungRotor";

export interface VibrationLabelState {
  text: string;
  background: string;
}

export class UpdateVibrationData {
  vibD: Complex | null = null;
  vibV: Complex | null = null;
  opSpeed = 0;
  type = 0;
  unit = 0;
  vibString = "";
  vibStringIso = "";
  factorsDisplacement = [1000000.0, 2000000.0, 39370.078740157485, 78740.15748031497];
  factorsVelocity = [
    1000.0 / Math.sqrt(2.0),
    1000.0,
    1000.0 / (25.4 * Math.sqrt(2.0)),
    39.37007874015748,
  ];
  severityISO = [
    0.0014 * Math.sqrt(2.0),
    0.0028 * Math.sqrt(2.0),
    0.0045 * Math.sqrt(2.0),
  ];

  constructor(
    private getSpeedRpm: () => number,
    private getType: () => number,
    private getUnit: () => number,
    private getUnitText: (unit: number) => string,
    private rotor: RigidRotor,
    private setB1Label: (s: VibrationLabelState) => void,
    private setB2Label: (s: VibrationLabelState) => void,
    private getFlexibleState?: () => FlexibleState,
  ) {}

  // The explicit rigid/flexible branch check. Rigid branch: the exact
  // original getVibration path. Flexible branch: modal factors from
  // lib/flexibleRotor.ts. Centre-hung only, beyond 0.80 * Fn1.
  private bearingDisplacement(bearingNo: number, errorFactor: number): Complex {
    const state = this.getFlexibleState?.();
    if (state && state.overhung) {
      const { fn1Hz } = overhungFrequencies(
        this.rotor,
        state.mountStiffnessSlider,
      );
      if (this.opSpeed / (2.0 * Math.PI) > 0.8 * fn1Hz) {
        return overhungVibration(
          this.rotor,
          bearingNo,
          this.opSpeed,
          errorFactor,
          state,
        );
      }
    } else if (state) {
      const { fn1Hz } = naturalFrequencies(
        this.rotor.getTotalMass(),
        state.mountStiffnessSlider,
        this.rotor.getBearingSeparation(),
        rotorCentreU(this.rotor),
      );
      if (isFlexibleBranch(state.overhung, this.opSpeed / (2.0 * Math.PI), fn1Hz)) {
        return flexibleVibration(
          this.rotor,
          bearingNo,
          this.opSpeed,
          errorFactor,
          state,
        );
      }
    }
    return this.rotor.getVibration(bearingNo, this.opSpeed, errorFactor);
  }

  // UpdateVibrationDataClass.actionPerformed (300 ms Swing Timer)
  actionPerformed(): void {
    this.updateVibData(0.5);
  }

  updateVibData(errorFactor: number): void {
    this.vibString = "";
    this.opSpeed = (this.getSpeedRpm() * 2.0 * Math.PI) / 60.0;
    this.type = this.getType();
    this.unit = this.getUnit();

    this.vibD = this.bearingDisplacement(1, errorFactor);
    this.vibV = Complex.multiply(this.vibD, this.opSpeed);
    this.vibV.setAng(this.vibV.getAng() + 90.0);
    this.vibStringIso = "Left: zone ";
    let b1Background: string;
    if (this.vibV.getMag() > this.severityISO[2]) {
      b1Background = "rgb(255,0,0)"; // Color.RED
      this.vibStringIso += "D";
    } else if (this.vibV.getMag() > this.severityISO[1]) {
      b1Background = "rgb(255,200,0)"; // Color.ORANGE
      this.vibStringIso += "C";
    } else if (this.vibV.getMag() > this.severityISO[0]) {
      b1Background = "rgb(255,255,0)"; // Color.YELLOW
      this.vibStringIso += "B";
    } else {
      b1Background = "rgb(0,255,0)"; // Color.GREEN
      this.vibStringIso += "A";
    }
    this.vibString += "[" + this.getUnitText(this.unit) + "] Left: ";
    if (this.type === 0) {
      this.vibV.multiplyBy(this.factorsVelocity[this.unit]);
      this.setB1Label({ text: this.vibV.toString(), background: b1Background });
      this.vibString += this.vibV.toString();
    } else {
      this.vibD.multiplyBy(this.factorsDisplacement[this.unit]);
      this.setB1Label({ text: this.vibD.toString(), background: b1Background });
      this.vibString += this.vibD.toString();
    }

    this.vibString += ", Right: ";
    this.vibD = this.bearingDisplacement(2, errorFactor);
    this.vibV = Complex.multiply(this.vibD, this.opSpeed);
    this.vibV.setAng(this.vibV.getAng() + 90.0);
    this.vibStringIso += ", Right: zone ";
    let b2Background: string;
    if (this.vibV.getMag() > this.severityISO[2]) {
      b2Background = "rgb(255,0,0)";
      this.vibStringIso += "D";
    } else if (this.vibV.getMag() > this.severityISO[1]) {
      b2Background = "rgb(255,200,0)";
      this.vibStringIso += "C";
    } else if (this.vibV.getMag() > this.severityISO[0]) {
      b2Background = "rgb(255,255,0)";
      this.vibStringIso += "B";
    } else {
      b2Background = "rgb(0,255,0)";
      this.vibStringIso += "A";
    }
    if (this.type === 0) {
      this.vibV.multiplyBy(this.factorsVelocity[this.unit]);
      this.setB2Label({ text: this.vibV.toString(), background: b2Background });
      this.vibString += this.vibV.toString();
    } else {
      this.vibD.multiplyBy(this.factorsDisplacement[this.unit]);
      this.setB2Label({ text: this.vibD.toString(), background: b2Background });
      this.vibString += this.vibD.toString();
    }
  }

  getVib(errorFactor: number): string {
    this.updateVibData(errorFactor);
    return this.vibString;
  }

  getVibIso(errorFactor: number): string {
    this.updateVibData(errorFactor);
    return this.vibStringIso;
  }
}
