"use client";

// Port of balsim.MassAddDialog (decompiled MassAddDialog.java): modal
// "Add balancing weight" dialog with Mass/Angle/Axial position/Radius
// spinners. Committed spinner changes live-update the selected mass in
// the parent (MassAddDialog.updateMass -> BalSim.updateSelectedMassFromDialog);
// typed text commits on Enter/focus loss and reverts if invalid or out
// of range, as JSpinner.NumberEditor does. Closing with the window X
// (or Escape) only disposes the dialog in the original
// (DISPOSE_ON_CLOSE) and does not cancel the added mass; Cancel removes it.
import { useRef, useState } from "react";
import { ExcentricMass } from "../lib/ExcentricMass";
import SpinnerInput from "./SpinnerInput";
import { dialogKeyDown } from "./dialogKeyboard";

interface Props {
  // MassAddDialog.customInit(maxAx, minRad, maxRad) arguments
  maxAx: number;
  minRad: number;
  maxRad: number;
  onUpdateMass: (mass: ExcentricMass) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
}

export default function MassAddDialog({
  maxAx,
  minRad,
  maxRad,
  onUpdateMass,
  onConfirm,
  onCancel,
  onClose,
}: Props) {
  // MassAddDialog.customInit spinner models
  const massFactor = ExcentricMass.getMassFactor();
  const lengthFactor = ExcentricMass.getLengthFactor();
  const stepMass = massFactor === 1000.0 ? 1.0 : 0.1;
  const massModel = { value: 0.0, min: 0.0, max: 5.0 * massFactor, step: stepMass };
  const angleModel = { value: 0.0, min: -1.0, max: 360.0, step: 1.0 };
  const axialModel = {
    value: Math.round(maxAx * 0.5 * lengthFactor),
    min: 0.0,
    max: Math.ceil(maxAx * lengthFactor),
    step: 1.0,
  };
  const radiusModel = {
    value: Math.round(maxRad * lengthFactor),
    min: Math.floor(minRad * lengthFactor),
    max: Math.ceil(maxRad * lengthFactor),
    step: 1.0,
  };

  const [mass, setMass] = useState(massModel.value);
  const [angle, setAngle] = useState(angleModel.value);
  const [axial, setAxial] = useState(axialModel.value);
  const [radius, setRadius] = useState(radiusModel.value);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  // Latest committed spinner values. A typed value commits on focus loss
  // (JSpinner.NumberEditor) just before the OK click is delivered, so
  // confirmMass must read these, not possibly stale render closures.
  const valuesRef = useRef({ mass, angle, axial, radius });
  valuesRef.current = { mass, angle, axial, radius };

  // MassAddDialog.updateMass()
  const updateMass = (m: number, a: number, x: number, r: number) => {
    const newMass = new ExcentricMass();
    newMass.setMass(m / ExcentricMass.getMassFactor());
    newMass.setAngle(a);
    newMass.setAxialPosition(x / ExcentricMass.getLengthFactor());
    newMass.setRadius(r / ExcentricMass.getLengthFactor());
    onUpdateMass(newMass);
  };

  const spinner = (
    label: string,
    value: number,
    model: { min: number; max: number; step: number },
    onCommit: (v: number) => void,
    autoFocus = false,
  ) => (
    <SpinnerInput
      className="balsim-spinner"
      style={{ width: 69 }}
      value={value}
      min={model.min}
      max={model.max}
      step={model.step}
      onCommit={onCommit}
      autoFocus={autoFocus}
      ariaLabel={label}
    />
  );

  return (
    <div
      className="balsim-dialog-overlay"
      onKeyDown={(e) => dialogKeyDown(e, dialogRef, onClose)}
    >
      <div
        className="balsim-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Add balancing weight"
        ref={dialogRef}
      >
        <div className="balsim-dialog-title">
          <span>Add balancing weight</span>
          <button className="balsim-dialog-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="balsim-dialog-body">
          <div className="balsim-dialog-row">
            <label style={{ width: 96 }}>Mass</label>
            {spinner(
              "Mass",
              mass,
              massModel,
              (v) => {
                setMass(v);
                valuesRef.current.mass = v;
                updateMass(v, valuesRef.current.angle, valuesRef.current.axial, valuesRef.current.radius);
              },
              true,
            )}
            <span>{ExcentricMass.getMassUnits()}</span>
          </div>
          <div className="balsim-dialog-row">
            <label style={{ width: 96 }}>Angle</label>
            {spinner("Angle", angle, angleModel, (v) => {
              // MassAddDialog.validateAngleSpinner()
              let a = v;
              if (a > 359.0) a = 0.0;
              if (a < 0.0) a = 359.0;
              setAngle(a);
              valuesRef.current.angle = a;
              updateMass(valuesRef.current.mass, a, valuesRef.current.axial, valuesRef.current.radius);
            })}
            <span>°</span>
          </div>
          <div className="balsim-dialog-row">
            <label style={{ width: 96 }}>Axial position</label>
            {spinner("Axial position", axial, axialModel, (v) => {
              setAxial(v);
              valuesRef.current.axial = v;
              updateMass(valuesRef.current.mass, valuesRef.current.angle, v, valuesRef.current.radius);
            })}
            <span>{ExcentricMass.getLengthUnits()}</span>
          </div>
          <div className="balsim-dialog-row">
            <label style={{ width: 96 }}>Radius</label>
            {spinner("Radius", radius, radiusModel, (v) => {
              setRadius(v);
              valuesRef.current.radius = v;
              updateMass(valuesRef.current.mass, valuesRef.current.angle, valuesRef.current.axial, v);
            })}
            <span>{ExcentricMass.getLengthUnits()}</span>
          </div>
          <div className="balsim-dialog-buttons">
            <button
              className="balsim-button"
              style={{ width: 80 }}
              onClick={() => {
                // MassAddDialog.confirmMass()
                const v = valuesRef.current;
                updateMass(v.mass, v.angle, v.axial, v.radius);
                onConfirm();
              }}
            >
              OK
            </button>
            <button
              className="balsim-button"
              style={{ width: 80 }}
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
