"use client";

// Port of RigidRotor$RotorSketch (decompiled RigidRotor$RotorSketch.java)
// paint() and its drawing helpers, onto a 638x220 canvas (the original
// rotorSketchPanel preferred size). User-space coordinates and drawing
// order follow the Java code; access$NNN synthetic accessors are resolved
// to the RigidRotor fields they read.
import { useEffect, useRef } from "react";
import { RigidRotor } from "../lib/RigidRotor";
import type { FlexAmplitudes } from "../lib/flexibleRotor";

interface Props {
  rotor: RigidRotor;
  drawMasses: boolean;
  selectedMassIndex: number;
  drawingAngle: number;
  turningSense: number; // 1 = C.W., -1 = C.C.W. (RotorSketch.TurningSense)
  // Modal flexing amplitudes; the rotor body itself bends with these.
  flex?: FlexAmplitudes | null;
}

const PANEL_WIDTH = 638;
const PANEL_HEIGHT = 220;

export default function RotorSketch({
  rotor,
  drawMasses,
  selectedMassIndex,
  drawingAngle,
  turningSense,
  flex,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g2 = canvas.getContext("2d");
    if (!g2) return;
    paint(g2);
  });

  function paint(g2: CanvasRenderingContext2D) {
    const Radius = rotor.getRadius();
    const Width = rotor.getWidth();
    const BearingSeparation = rotor.getBearingSeparation();
    const AxialStart = rotor.getAxialPosition();
    const BEARING = RigidRotor.SK_BEARING_SIZE;
    const PED_W = RigidRotor.SK_PEDESTAL_WIDTH;
    const PED_H = RigidRotor.SK_PEDESTAL_HEIGHT;
    const SHAFT_R = RigidRotor.SK_SHAFT_RADIUS;
    const PLOTS_SEP = RigidRotor.SK_PLOTS_SEPARATION;

    // RotorSketch.updateScaleFactors()
    const MaxY = Math.max(Radius, PED_H * 1.1 + BEARING / 2.0);
    let MaxX = rotor.isOverHung()
      ? PED_W + AxialStart + Width
      : BearingSeparation + 2.0 * PED_W;
    MaxX = MaxX + (PLOTS_SEP + 2.0 * Radius);
    let Scale = PANEL_WIDTH / MaxX;
    const tempScale = PANEL_HEIGHT / (2.0 * MaxY);
    if (tempScale < Scale) Scale = tempScale;
    Scale *= 0.97;
    const OffsetX = (PANEL_WIDTH / Scale - MaxX) / 2.0;
    const OffsetY = -(PANEL_HEIGHT / Scale) / 2.0;

    // RotorSketch.drawFill(shape, color): alpha 128 fill while DrawMasses,
    // outline always SK_LINE_COLOR.
    const drawFill = (path: Path2D, color: string) => {
      g2.save();
      if (drawMasses) g2.globalAlpha = 128 / 255;
      g2.fillStyle = color;
      g2.fill(path);
      g2.restore();
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      g2.stroke(path);
    };
    const rect = (x: number, y: number, w: number, h: number) => {
      const p = new Path2D();
      p.rect(x, y, w, h);
      return p;
    };
    const ellipse = (x: number, y: number, w: number, h: number) => {
      const p = new Path2D();
      p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      return p;
    };
    const poly = (pts: [number, number][]) => {
      const p = new Path2D();
      p.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) p.lineTo(pts[k][0], pts[k][1]);
      p.closePath();
      return p;
    };
    const line = (x1: number, y1: number, x2: number, y2: number) => {
      g2.beginPath();
      g2.moveTo(x1, y1);
      g2.lineTo(x2, y2);
      g2.stroke();
    };
    // java.awt.geom.Arc2D.Double sampling: point at angle t (degrees) is
    // (cx + rx*cos t, cy - ry*sin t) in user space.
    const arcPath = (
      x: number,
      y: number,
      w: number,
      h: number,
      startDeg: number,
      extentDeg: number,
      moveFirst: boolean,
      path?: Path2D,
    ) => {
      const p = path ?? new Path2D();
      const cx = x + w / 2;
      const cy = y + h / 2;
      const steps = Math.max(2, Math.ceil(Math.abs(extentDeg) / 2));
      for (let s = 0; s <= steps; s++) {
        const t = ((startDeg + (extentDeg * s) / steps) * Math.PI) / 180.0;
        const px = cx + (w / 2) * Math.cos(t);
        const py = cy - (h / 2) * Math.sin(t);
        if (s === 0 && moveFirst) p.moveTo(px, py);
        else p.lineTo(px, py);
      }
      return p;
    };

    // RotorSketch.paint()
    g2.setTransform(1, 0, 0, 1, 0, 0);
    g2.fillStyle = RigidRotor.SK_BG_COLOR;
    g2.fillRect(0, 0, PANEL_WIDTH, PANEL_HEIGHT);
    g2.lineWidth = 1.0 / Scale;
    g2.scale(Scale, -Scale);
    g2.translate(OffsetX, OffsetY);
    g2.strokeStyle = RigidRotor.SK_LINE_COLOR;

    const masses = rotor.getBalancingMassList();

    // Flexing: vertical deflection of the shaft centreline at side-view
    // x. Mode 1 arch sin(pi*u), mode 2 S-shape sin(2*pi*u), u measured
    // between the bearings; each oscillates with shaft rotation at its
    // modal phase, so the shape flips above each critical.
    const deflect = (x: number): number => {
      if (!flex || (flex.mode1Amp === 0 && flex.mode2Amp === 0)) return 0;
      const u = (x - PED_W) / BearingSeparation;
      if (rotor.isOverHung()) {
        // Overhung shape: shaft pivots between the bearings, maximum
        // deflection at the disc end, disc tilts with the slope.
        const centreU =
          (AxialStart + Width / 2.0) / BearingSeparation;
        const shape =
          u <= 1.0
            ? -0.3 * (1.0 - u)
            : Math.min(1.0, (u - 1.0) / Math.max(0.1, centreU - 1.0));
        return (
          flex.mode1Amp *
          shape *
          Math.cos(drawingAngle - (flex.mode1PhaseDeg * Math.PI) / 180.0)
        );
      }
      const a1 =
        flex.mode1Amp *
        Math.sin(Math.PI * u) *
        Math.cos(drawingAngle - (flex.mode1PhaseDeg * Math.PI) / 180.0);
      const a2 =
        flex.mode2Amp *
        Math.sin(2.0 * Math.PI * u) *
        Math.cos(drawingAngle - (flex.mode2PhaseDeg * Math.PI) / 180.0);
      return a1 + a2;
    };
    const flexing = !!flex && (flex.mode1Amp > 0 || flex.mode2Amp > 0);
    // Front-view centre offset (circular whirl: x in quadrature).
    const centreU = (AxialStart + Width / 2.0) / BearingSeparation;
    const centreDy = flexing ? deflect(PED_W + AxialStart + Width / 2.0) : 0;
    const centreDx = flexing
      ? turningSense *
        (flex.mode1Amp *
          Math.sin(Math.PI * centreU) *
          Math.sin(drawingAngle - (flex.mode1PhaseDeg * Math.PI) / 180.0) +
        flex.mode2Amp *
          Math.sin(2.0 * Math.PI * centreU) *
          Math.sin(drawingAngle - (flex.mode2PhaseDeg * Math.PI) / 180.0))
      : 0;

    // drawMassesSideView(front)
    const drawMassesSideView = (front: boolean) => {
      const md = 10.0 / Scale;
      for (let i = 0; i < masses.length; i++) {
        const m = masses[i];
        if (
          (front || (!(m.getAngle() <= 90.0) && !(m.getAngle() >= 270.0))) &&
          (!front || !(m.getAngle() > 90.0) || !(m.getAngle() < 270.0))
        ) {
          const cx = PED_W + AxialStart + m.getAxialPosition() - md / 2.0;
          const cy =
            -turningSense * m.getRadius() * Math.sin((m.getAngle() * Math.PI) / 180.0) -
            md / 2.0 +
            deflect(PED_W + AxialStart + m.getAxialPosition());
          drawFill(
            ellipse(cx, cy, md, md),
            i === selectedMassIndex
              ? RigidRotor.SK_SELECTED_MASS_COLOR
              : RigidRotor.SK_MASS_COLOR,
          );
        }
      }
    };

    // drawMassesFrontView()
    const drawMassesFrontView = () => {
      const md = 10.0 / Scale;
      for (let i = 0; i < masses.length; i++) {
        const m = masses[i];
        const cx =
          MaxX -
          Radius -
          m.getRadius() * Math.cos((m.getAngle() * Math.PI) / 180.0) -
          md / 2.0;
        const cy =
          -turningSense * m.getRadius() * Math.sin((m.getAngle() * Math.PI) / 180.0) -
          md / 2.0;
        drawFill(
          ellipse(cx, cy, md, md),
          i === selectedMassIndex
            ? RigidRotor.SK_SELECTED_MASS_COLOR
            : RigidRotor.SK_MASS_COLOR,
        );
      }
    };

    // drawTurningSenseArrow()
    const drawTurningSenseArrow = () => {
      const sepPix = 15.0 / Scale;
      const initAngle = 225.0;
      g2.save();
      g2.lineWidth = 2.0 / Scale;
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      g2.stroke(
        arcPath(
          MaxX - 2.0 * Radius - sepPix,
          -Radius - sepPix,
          2.0 * (Radius + sepPix),
          2.0 * (Radius + sepPix),
          initAngle,
          -20 * turningSense,
          true,
        ),
      );
      const ax =
        MaxX - Radius + (Radius + sepPix) * Math.cos((Math.PI * 5.0) / 4.0);
      const ay = -(Radius + sepPix) * Math.sin((Math.PI * 5.0) / 4.0);
      drawFill(
        poly([
          [ax, ay],
          [ax, ay - turningSense * (5.0 / Scale)],
          [ax - turningSense * (5.0 / Scale), ay],
        ]),
        RigidRotor.SK_LINE_COLOR,
      );
      g2.restore();
    };

    // drawPedestalsBearingsSideView()
    const drawPedestalsBearingsSideView = () => {
      drawFill(rect(PED_W - BEARING, -BEARING / 2.0, BEARING, BEARING), RigidRotor.SK_BEARING_COLOR);
      drawFill(
        rect(PED_W + BearingSeparation, -BEARING / 2.0, BEARING, BEARING),
        RigidRotor.SK_BEARING_COLOR,
      );
      if (!drawMasses) {
        drawFill(
          ellipse(PED_W - BEARING / 2.0 - BEARING / 14.0, -BEARING / 14.0, BEARING / 7.0, BEARING / 7.0),
          RigidRotor.SK_SENSOR_COLOR,
        );
        drawFill(
          ellipse(
            PED_W + BearingSeparation + BEARING / 2.0 - BEARING / 14.0,
            -BEARING / 14.0,
            BEARING / 7.0,
            BEARING / 7.0,
          ),
          RigidRotor.SK_SENSOR_COLOR,
        );
      }
      drawFill(
        poly([
          [0.0, -PED_H - BEARING / 2.0],
          [PED_W - BEARING, -BEARING / 2.0],
          [PED_W, -BEARING / 2.0],
          [PED_W, -PED_H - BEARING / 2.0],
        ]),
        RigidRotor.SK_PEDESTAL_COLOR,
      );
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      for (let i = 0; i < 10; i++) {
        line(
          (i * PED_W) / 10.0,
          -PED_H - BEARING / 2.0 - PED_W / 10.0,
          ((i + 1) * PED_W) / 10.0,
          -PED_H - BEARING / 2.0,
        );
      }
      drawFill(
        poly([
          [PED_W + BearingSeparation, -PED_H - BEARING / 2.0],
          [PED_W + BearingSeparation, -BEARING / 2.0],
          [PED_W + BearingSeparation + BEARING, -BEARING / 2.0],
          [2.0 * PED_W + BearingSeparation, -PED_H - BEARING / 2.0],
        ]),
        RigidRotor.SK_PEDESTAL_COLOR,
      );
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      for (let i = 0; i < 10; i++) {
        line(
          (i * PED_W) / 10.0 + PED_W + BearingSeparation,
          -PED_H - BEARING / 2.0 - PED_W / 10.0,
          ((i + 1) * PED_W) / 10.0 + PED_W + BearingSeparation,
          -PED_H - BEARING / 2.0,
        );
      }
    };

    // drawPedestalBearingFrontView()
    const drawPedestalBearingFrontView = () => {
      drawFill(
        poly([
          [MaxX - Radius - PED_W / 2.0, -PED_H - BEARING / 2.0],
          [MaxX - Radius - BEARING / 2.0, -BEARING / 2.0],
          [MaxX - Radius + BEARING / 2.0, -BEARING / 2.0],
          [MaxX - Radius + PED_W / 2.0, -PED_H - BEARING / 2.0],
        ]),
        RigidRotor.SK_PEDESTAL_COLOR,
      );
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      for (let i = 0; i < 10; i++) {
        line(
          (i * PED_W) / 10.0 + MaxX - Radius - PED_W / 2.0,
          -PED_H - BEARING / 2.0 - PED_W / 10.0,
          ((i + 1) * PED_W) / 10.0 + MaxX - Radius - PED_W / 2.0,
          -PED_H - BEARING / 2.0,
        );
      }
      const p = new Path2D();
      p.moveTo(MaxX - Radius - BEARING / 2.0, 0.0);
      p.lineTo(MaxX - Radius - BEARING / 2.0, -BEARING / 2.0);
      p.lineTo(MaxX - Radius + BEARING / 2.0, -BEARING / 2.0);
      arcPath(MaxX - Radius - BEARING / 2.0, -(BEARING / 2.0), BEARING, BEARING, 0.0, -180.0, false, p);
      p.closePath();
      drawFill(p, RigidRotor.SK_BEARING_COLOR);
      if (!drawMasses) {
        drawFill(
          rect(
            MaxX - Radius - BEARING / 2.0 - BEARING / 4.0,
            -BEARING / 14.0,
            BEARING / 4.0,
            BEARING / 7.0,
          ),
          RigidRotor.SK_SENSOR_COLOR,
        );
      }
    };

    // drawRotorBodySideView()
    const drawRotorBodySideView = () => {
      if (!flexing) {
        drawFill(rect(PED_W + AxialStart, -Radius, Width, 2.0 * Radius), RigidRotor.SK_ROTOR_COLOR);
      } else {
        // The rotor body itself bends: top and bottom edges follow the
        // deflection shape across its width.
        const steps = 40;
        const pts: [number, number][] = [];
        for (let k = 0; k <= steps; k++) {
          const x = PED_W + AxialStart + (Width * k) / steps;
          pts.push([x, deflect(x) + Radius]);
        }
        for (let k = steps; k >= 0; k--) {
          const x = PED_W + AxialStart + (Width * k) / steps;
          pts.push([x, deflect(x) - Radius]);
        }
        drawFill(poly(pts), RigidRotor.SK_ROTOR_COLOR);
      }
      if (!drawMasses) {
        g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
        for (let i = 0; i < RigidRotor.SK_ROTOR_SEGMENTS; i++) {
          const tempAng =
            (((i * 2 * Math.PI) / RigidRotor.SK_ROTOR_SEGMENTS + drawingAngle) %
              (Math.PI * 2) +
              Math.PI * 2) %
            (Math.PI * 2);
          if (tempAng < Math.PI / 2 || tempAng > (Math.PI * 3.0) / 2.0) {
            const yOff = Radius * Math.sin(tempAng);
            if (!flexing) {
              line(PED_W + AxialStart, yOff, PED_W + AxialStart + Width, yOff);
            } else {
              g2.beginPath();
              const steps = 40;
              for (let k = 0; k <= steps; k++) {
                const x = PED_W + AxialStart + (Width * k) / steps;
                const y = deflect(x) + yOff;
                if (k === 0) g2.moveTo(x, y);
                else g2.lineTo(x, y);
              }
              g2.stroke();
            }
          }
        }
      }
    };

    // drawRotorBodyFrontView()
    const drawRotorBodyFrontView = () => {
      drawFill(
        ellipse(
          MaxX - 2.0 * Radius + centreDx,
          -Radius + centreDy,
          2.0 * Radius,
          2.0 * Radius,
        ),
        RigidRotor.SK_ROTOR_COLOR,
      );
      g2.strokeStyle = RigidRotor.SK_LINE_COLOR;
      for (let i = 0; i < RigidRotor.SK_ROTOR_SEGMENTS; i++) {
        const tempAng =
          ((i * 2 * Math.PI) / RigidRotor.SK_ROTOR_SEGMENTS - drawingAngle) %
          (Math.PI * 2);
        line(
          MaxX - Radius + centreDx + SHAFT_R * Math.cos(tempAng),
          centreDy + SHAFT_R * Math.sin(tempAng),
          MaxX - Radius + centreDx + Radius * Math.cos(tempAng),
          centreDy + Radius * Math.sin(tempAng),
        );
      }
      if (drawMasses) {
        const d = SHAFT_R * 0.25;
        const sinT = -Math.sin(drawingAngle);
        const cosT = Math.cos(drawingAngle);
        drawFill(
          poly([
            [MaxX - Radius + (-SHAFT_R + d) * cosT - d * sinT, (-SHAFT_R + d) * sinT + d * cosT],
            [MaxX - Radius + (-SHAFT_R - d) * cosT - d * sinT, (-SHAFT_R - d) * sinT + d * cosT],
            [MaxX - Radius + (-SHAFT_R - d) * cosT + d * sinT, (-SHAFT_R - d) * sinT - d * cosT],
            [MaxX - Radius + (-SHAFT_R + d) * cosT + d * sinT, (-SHAFT_R + d) * sinT - d * cosT],
          ]),
          RigidRotor.SK_SHAFT_COLOR,
        );
      }
    };

    // paint() body, in original order. drawDimensions() is omitted: its
    // DrawDimension field is never set anywhere in the applet (always 0),
    // so it draws nothing.
    if (drawMasses) drawMassesSideView(false);
    const shaftLength =
      AxialStart < BearingSeparation
        ? BearingSeparation + 2.0 * BEARING
        : AxialStart + Width + BEARING;
    if (!flexing) {
      drawFill(
        rect(PED_W - BEARING, -SHAFT_R, shaftLength, 2.0 * SHAFT_R),
        RigidRotor.SK_SHAFT_COLOR,
      );
    } else {
      const steps = 60;
      const pts: [number, number][] = [];
      for (let k = 0; k <= steps; k++) {
        const x = PED_W - BEARING + (shaftLength * k) / steps;
        pts.push([x, deflect(x) + SHAFT_R]);
      }
      for (let k = steps; k >= 0; k--) {
        const x = PED_W - BEARING + (shaftLength * k) / steps;
        pts.push([x, deflect(x) - SHAFT_R]);
      }
      drawFill(poly(pts), RigidRotor.SK_SHAFT_COLOR);
    }
    drawPedestalsBearingsSideView();
    drawRotorBodySideView();
    if (drawMasses) drawMassesSideView(true);
    g2.strokeStyle = RigidRotor.SK_SEPARATION_LINE_COLOR;
    line(
      MaxX - 2.0 * Radius - PLOTS_SEP / 2.0,
      MaxY,
      MaxX - 2.0 * Radius - PLOTS_SEP / 2.0,
      -MaxY,
    );
    if (rotor.isOverHung()) drawPedestalBearingFrontView();
    drawRotorBodyFrontView();
    if (!rotor.isOverHung()) drawPedestalBearingFrontView();
    drawFill(
      ellipse(
        MaxX - Radius - SHAFT_R + centreDx,
        -SHAFT_R + centreDy,
        2.0 * SHAFT_R,
        2.0 * SHAFT_R,
      ),
      RigidRotor.SK_SHAFT_COLOR,
    );
    if (drawMasses) drawTurningSenseArrow();
    if (drawMasses) drawMassesFrontView();
  }

  return (
    <canvas
      ref={canvasRef}
      width={PANEL_WIDTH}
      height={PANEL_HEIGHT}
      style={{ display: "block", width: PANEL_WIDTH, height: PANEL_HEIGHT }}
    />
  );
}
