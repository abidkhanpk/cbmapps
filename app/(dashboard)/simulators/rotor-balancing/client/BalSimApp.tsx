"use client";

// Port of balsim.BalSim (decompiled BalSim.java): 670x600 applet area,
// AbsoluteConstraints coordinates, tab flow, start/stop, log, report.
// Method names below mirror the Java originals.
import { useEffect, useRef, useState } from "react";
import { RigidRotor } from "../lib/RigidRotor";
import { ExcentricMass } from "../lib/ExcentricMass";
import { UpdateClock } from "../lib/UpdateClock";
import {
  UpdateVibrationData,
  type VibrationLabelState,
} from "../lib/UpdateVibrationData";
import { groupedNoDecimalFormat, hashOneDecimalFormat } from "../lib/DecimalFormat";
import RotorSketch from "../components/RotorSketch";
import HelpDialog from "../components/HelpDialog";
import ReportDialog from "../components/ReportDialog";
import type { BalancingReportData } from "../lib/reportPdf";
import {
  flexAmplitudes,
  isFlexibleBranch,
  naturalFrequencies,
  rotorCentreU,
  zeta2FromZeta1,
  ZETA_DEFAULT_PERCENT,
  ZETA_MAX_PERCENT,
  ZETA_MIN_PERCENT,
} from "../lib/flexibleRotor";
import {
  overhungFlexAmplitude,
  overhungFrequencies,
} from "../lib/overhungRotor";
import {
  nextActualSpeed,
  phaseForSetpoint,
  type RotorPhase,
} from "../lib/speedRamp";
import MassAddDialog from "../components/MassAddDialog";
import SpinnerInput from "../components/SpinnerInput";
import { dialogKeyDown } from "../components/dialogKeyboard";

// BalSim TIME_* simulated job-time additions (seconds)
const TIME_START = 67;
const TIME_STOP = 244;
const TIME_ADD_MASS = 610;
const TIME_REMOVE_MASS = 590;

const VELOCITY_UNITS = ["mm/s rms", "mm/s pk", "ips rms", "ips pk"];
const DISPLACEMENT_UNITS = ["μm pk", "μm pk-pk", "mil pk", "mil pk-pk"];
// Default measure (Abid, Dec 31 2026): Displacement in μm pk-pk.
// Switching Measure returns to that type's default unit.
const DEFAULT_VIB_TYPE = 1; // Displacement
const DEFAULT_VIB_UNIT: Record<number, number> = {
  0: 0, // Velocity: mm/s rms
  1: 1, // Displacement: μm pk-pk
};

function abs(x: number, y: number, w?: number, h?: number): React.CSSProperties {
  return { position: "absolute", left: x, top: y, width: w, height: h };
}

export default function BalSimApp() {
  const rotorRef = useRef<RigidRotor | null>(null);
  if (!rotorRef.current) rotorRef.current = new RigidRotor();
  const rotor = rotorRef.current;

  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const [tab, setTab] = useState(0);
  const [jobStarted, setJobStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [finishEnabled, setFinishEnabled] = useState(false);
  const [drawMasses, setDrawMasses] = useState(false);
  const [drawingAngle, setDrawingAngle] = useState(0);
  const [turningSense, setTurningSense] = useState(1);
  const [selectedMassIndex, setSelectedMassIndex] = useState(-1);

  const [rotorType, setRotorType] = useState(0);
  const [turnSenseIdx, setTurnSenseIdx] = useState(0);
  const [unbalanceIdx, setUnbalanceIdx] = useState(0);
  const [speed, setSpeed] = useState(1800.0);
  const [mountStiffness, setMountStiffness] = useState(50);
  // Flexible-rotor damping zeta1 in percent (zeta2 = 1.5 * zeta1);
  // set in Set up only, frozen once the job starts.
  const [zetaPercent, setZetaPercent] = useState(ZETA_DEFAULT_PERCENT);
  const [showMassFn, setShowMassFn] = useState(true);
  const [showFlex, setShowFlex] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  // Run-up / coast-down ramp and pinned vibration capture.
  const [actualSpeed, setActualSpeed] = useState(0);
  const [phase, setPhase] = useState<RotorPhase>("stopped");
  const [rampEnabled, setRampEnabled] = useState(false);
  const [rampRate, setRampRate] = useState(1.0);
  const [pinned, setPinned] = useState<{
    b1: VibrationLabelState;
    b2: VibrationLabelState;
  } | null>(null);
  const [reportData, setReportData] = useState<BalancingReportData | null>(null);
  const [lengthUnitsIdx, setLengthUnitsIdx] = useState(0);
  const [massUnitsIdx, setMassUnitsIdx] = useState(0);
  const [lengthFactor, setLengthFactor] = useState(100.0);

  // Geometry slider values and read-only text field values (BalSim fields)
  const [sliders, setSliders] = useState({ radius: 50, width: 50, sep: 100, axial: 25 });
  const [tfs, setTfs] = useState({ radius: 50, width: 50, sep: 100, axial: 25 });

  const [vibType, setVibType] = useState(DEFAULT_VIB_TYPE);
  const [vibUnit, setVibUnit] = useState(DEFAULT_VIB_UNIT[DEFAULT_VIB_TYPE]);
  const [b1Label, setB1Label] = useState<VibrationLabelState>({
    text: "--------",
    background: "rgb(255,255,255)",
  });
  const [b2Label, setB2Label] = useState<VibrationLabelState>({
    text: "--------",
    background: "rgb(255,255,255)",
  });
  const [clockLabel, setClockLabel] = useState("00h 00m 00s");
  const [log, setLog] = useState("");
  const [dialog, setDialog] = useState<null | { maxAx: number; minRad: number; maxRad: number; key: number }>(null);
  const [warningOpen, setWarningOpen] = useState(false);

  // Mirrors for timer callbacks
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const vibTypeRef = useRef(vibType);
  vibTypeRef.current = vibType;
  const vibUnitRef = useRef(vibUnit);
  vibUnitRef.current = vibUnit;
  const turningSenseRef = useRef(turningSense);
  turningSenseRef.current = turningSense;
  const mountStiffnessRef = useRef(mountStiffness);
  mountStiffnessRef.current = mountStiffness;
  const zetaPercentRef = useRef(zetaPercent);
  zetaPercentRef.current = zetaPercent;
  const actualSpeedRef = useRef(actualSpeed);
  actualSpeedRef.current = actualSpeed;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const rampEnabledRef = useRef(rampEnabled);
  rampEnabledRef.current = rampEnabled;
  const rampRateRef = useRef(rampRate);
  rampRateRef.current = rampRate;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;

  const clockRef = useRef<UpdateClock | null>(null);
  if (!clockRef.current) clockRef.current = new UpdateClock(setClockLabel);
  const clock = clockRef.current;

  const vibRef = useRef<UpdateVibrationData | null>(null);
  if (!vibRef.current) {
    vibRef.current = new UpdateVibrationData(
      () =>
        actualSpeedRef.current > 0 ? actualSpeedRef.current : speedRef.current,
      () => vibTypeRef.current,
      () => vibUnitRef.current,
      (unit) =>
        (vibTypeRef.current === 0 ? VELOCITY_UNITS : DISPLACEMENT_UNITS)[unit],
      rotor,
      setB1Label,
      setB2Label,
      () => ({
        overhung: rotor.isOverHung(),
        mountStiffnessSlider: mountStiffnessRef.current,
        zeta1: zetaPercentRef.current / 100.0,
      }),
    );
  }
  const updateVibrationData = vibRef.current;

  const rampTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Simulated TIME_START is charged once per start command, not for
  // every real-time setpoint change while already running.
  const chargeStartTimeRef = useRef(false);
  const animateTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const vibTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(
    () => () => {
      if (rampTimer.current) clearInterval(rampTimer.current);
      if (animateTimer.current) clearInterval(animateTimer.current);
      if (vibTimer.current) clearInterval(vibTimer.current);
      clock.stop();
    },
    [clock],
  );

  const lengthUnits = lengthUnitsIdx === 0 ? "cm" : "in";

  // BalSim.addLogItem: the timestamp is taken when the item is logged,
  // before any simulated-time addition that follows the call (e.g.
  // "Rotor start command" excludes TIME_START, "Weight removed"
  // excludes TIME_REMOVE_MASS, exactly as the Java call order does).
  const addLogItem = (logi: string) => {
    const line = clock.getElapsedTime() + " " + logi + "\n";
    setLog((prev) => prev + line);
  };

  // BalSim.resetBalanceJob
  const resetBalanceJob = () => {
    clock.stop();
    while (rotor.getBalancingMassList().length > 0) {
      rotor.removeExcentricMass(0);
    }
    setSelectedMassIndex(-1);
    setFinishEnabled(false);
    setLog("");
    setJobStarted(false);
    setPinned(null);
    setActualSpeed(0);
    setPhase("stopped");
    refresh();
  };

  // BalSim.tabbedPaneChanged. JTabbedPane fires its ChangeListener only
  // when the selected tab actually changes, so re-clicking the current
  // tab is a no-op (it must not regenerate the initial unbalance).
  const tabbedPaneChanged = (index: number) => {
    if (index === tab) return;
    if (index === 0) {
      setDrawMasses(false);
      setDrawingAngle(0);
      // The tab switches first and the modal warning appears over the
      // Set up panel, as in the original.
      setTab(0);
      if (jobStarted) {
        // changeSetupWarning(): Yes=0 resets, No=1 returns to Balance,
        // closing the dialog (-1) also falls through to reset in the original.
        setWarningOpen(true);
        return;
      }
    } else if (index === 1) {
      setDrawMasses(true);
      setDrawingAngle(0);
      const opSpeed = (speed * 2.0 * Math.PI) / 60.0;
      if (!jobStarted) {
        rotor.updateInitialUnbalance(unbalanceIdx, opSpeed);
        rotor.updateBearingStiffness(mountStiffness / 100.0, opSpeed);
        if (!clock.isRunning()) {
          addLogItem("Balance job started!");
          clock.start();
        }
      }
      setTab(1);
    } else {
      setTab(2);
    }
    refresh();
  };

  // changeSetupWarning() answers. No = MainTabbedPane.setSelectedIndex(1),
  // which fires tabbedPaneChanged for Balance: masses are drawn again.
  // (Job already started, so no unbalance regeneration / clock restart.)
  const warningAnswerNo = () => {
    setWarningOpen(false);
    setDrawMasses(true);
    setDrawingAngle(0);
    setTab(1);
    refresh();
  };
  // Yes, and closing the dialog (-1), fall through to resetBalanceJob()
  // and stay on Set up.
  const warningAnswerYesOrClose = () => {
    setWarningOpen(false);
    resetBalanceJob();
    setTab(0);
  };
  const warningDialogRef = useRef<HTMLDivElement | null>(null);

  // Geometry slider handlers (BalSim.updateRadius/Width/BearingSeparation/AxialPosition)
  const geometry = {
    radius: {
      min: Math.trunc(RigidRotor.MIN_RADIUS * lengthFactor),
      max: Math.trunc(RigidRotor.MAX_RADIUS * lengthFactor),
    },
    width: {
      min: Math.trunc(RigidRotor.MIN_WIDTH * lengthFactor),
      max: Math.trunc(RigidRotor.MAX_WIDTH * lengthFactor),
    },
    sep: {
      min: Math.trunc(RigidRotor.MIN_BEARING_SEPARATION * lengthFactor),
      max: Math.trunc(RigidRotor.MAX_BEARING_SEPARATION * lengthFactor),
    },
    axial: {
      min: Math.trunc(RigidRotor.MIN_AXIAL_START * lengthFactor),
      max: Math.trunc(RigidRotor.MAX_AXIAL_START * lengthFactor),
    },
  };

  const updateRadius = (value: number) => {
    rotor.setRadius(value / lengthFactor);
    setSliders((s) => ({ ...s, radius: Math.trunc(rotor.getRadius() * lengthFactor) }));
    setTfs((t) => ({ ...t, radius: rotor.getRadius() * lengthFactor }));
    refresh();
  };
  const updateWidth = (value: number) => {
    rotor.setWidth(value / lengthFactor);
    setSliders((s) => ({ ...s, width: Math.trunc(rotor.getWidth() * lengthFactor) }));
    setTfs((t) => ({ ...t, width: Math.trunc(rotor.getWidth() * lengthFactor) }));
    refresh();
  };
  const updateBearingSeparation = (value: number) => {
    rotor.setBearingSeparation(value / lengthFactor);
    setSliders((s) => ({
      ...s,
      sep: Math.trunc(rotor.getBearingSeparation() * lengthFactor),
    }));
    setTfs((t) => ({
      ...t,
      sep: Math.trunc(rotor.getBearingSeparation() * lengthFactor),
    }));
    refresh();
  };
  const updateAxialPosition = (value: number) => {
    rotor.setAxialPosition(value / lengthFactor);
    setSliders((s) => ({ ...s, axial: Math.trunc(rotor.getAxialPosition() * lengthFactor) }));
    setTfs((t) => ({ ...t, axial: Math.trunc(rotor.getAxialPosition() * lengthFactor) }));
    refresh();
  };

  // BalSim.updateRotorType (note: slider sync hard-codes *100 in the
  // original and does not refresh the text fields; ported as-is)
  const updateRotorType = (index: number) => {
    setRotorType(index);
    rotor.setOverHung(index !== 0);
    const clampSlider = (v: number, min: number, max: number) =>
      Math.min(max, Math.max(min, v));
    setSliders((s) => ({
      ...s,
      axial: clampSlider(
        Math.trunc(rotor.getAxialPosition() * 100.0),
        geometry.axial.min,
        geometry.axial.max,
      ),
      sep: clampSlider(
        Math.trunc(rotor.getBearingSeparation() * 100.0),
        geometry.sep.min,
        geometry.sep.max,
      ),
    }));
    refresh();
  };

  // BalSim.changeRotorTurningSense
  const changeRotorTurningSense = (index: number) => {
    setTurnSenseIdx(index);
    setTurningSense(index === 0 ? 1 : -1);
  };

  // BalSim.changeLengthUnits
  const changeLengthUnits = (index: number) => {
    setLengthUnitsIdx(index);
    const rad = tfs.radius / lengthFactor;
    const wid = tfs.width / lengthFactor;
    const sep = tfs.sep / lengthFactor;
    const axi = tfs.axial / lengthFactor;
    let newFactor: number;
    let units: string;
    if (index === 0) {
      newFactor = 100.0;
      units = "cm";
    } else {
      newFactor = 39.37007874015748;
      units = "in";
    }
    setLengthFactor(newFactor);
    setTfs({
      radius: rad * newFactor,
      width: wid * newFactor,
      sep: sep * newFactor,
      axial: axi * newFactor,
    });
    setSliders({
      radius: Math.trunc(rad * newFactor),
      width: Math.trunc(wid * newFactor),
      sep: Math.trunc(sep * newFactor),
      axial: Math.trunc(axi * newFactor),
    });
    ExcentricMass.setLengthUnits(units, newFactor);
    refresh();
  };

  // BalSim.changeMassUnits
  const changeMassUnits = (index: number) => {
    setMassUnitsIdx(index);
    if (index === 0) {
      ExcentricMass.setMassUnits("g", 1000.0);
    } else {
      ExcentricMass.setMassUnits("oz", 35.273368606701936);
    }
    refresh();
  };

  // BalSim.updateRotorMassLB(true), extended with Fn1/Fn2 and modal
  // damping values (shown/hidden together by the Mass/Fn toggle).
  const rotorMassText = (() => {
    const massFactor = massUnitsIdx === 0 ? 1.0 : 2.2046;
    const units = massUnitsIdx === 0 ? " kg" : " lb";
    const mass =
      "Rotor mass: " + hashOneDecimalFormat(rotor.getTotalMass() * massFactor) + units;
    if (rotor.isOverHung()) {
      const oh = overhungFrequencies(rotor, mountStiffness);
      return (
        mass +
        " · Fn1 " + oh.fn1Hz.toFixed(1) + " Hz (" +
        Math.round(oh.fn1Hz * 60) + " rpm)" +
        (oh.fnTiltHz !== null
          ? " · Fn tilt " + oh.fnTiltHz.toFixed(1) + " Hz (" +
            Math.round(oh.fnTiltHz * 60) + " rpm)"
          : "") +
        " · ζ1 " + zetaPercent.toFixed(1) + "%"
      );
    }
    const { fn1Hz, fn2Hz } = naturalFrequencies(
      rotor.getTotalMass(),
      mountStiffness,
      rotor.getBearingSeparation(),
      rotorCentreU(rotor),
    );
    const zeta1 = zetaPercent;
    const zeta2 = zeta2FromZeta1(zetaPercent);
    return (
      mass +
      " · Fn1 " + fn1Hz.toFixed(1) + " Hz (" + Math.round(fn1Hz * 60) + " rpm)" +
      " · Fn2 " + fn2Hz.toFixed(1) + " Hz (" + Math.round(fn2Hz * 60) + " rpm)" +
      " · ζ1 " + zeta1.toFixed(1) + "% · ζ2 " + zeta2.toFixed(1) + "%"
    );
  })();

  // Log line for the flexible regime; null in the rigid branch so the
  // rigid log stays exactly as the original.
  const flexibleLogLine = (speedRpm: number): string | null => {
    if (rotor.isOverHung()) {
      const oh = overhungFrequencies(rotor, mountStiffness);
      if (speedRpm / 60.0 <= 0.8 * oh.fn1Hz) return null;
      return (
        "Flexible regime (overhung): Fn1 " + oh.fn1Hz.toFixed(1) +
        " Hz, ζ1 " + zetaPercent.toFixed(1) + "%"
      );
    }
    const { fn1Hz, fn2Hz } = naturalFrequencies(
      rotor.getTotalMass(),
      mountStiffness,
      rotor.getBearingSeparation(),
      rotorCentreU(rotor),
    );
    if (!isFlexibleBranch(false, speedRpm / 60.0, fn1Hz)) return null;
    return (
      "Flexible regime: Fn1 " + fn1Hz.toFixed(1) + " Hz, Fn2 " +
      fn2Hz.toFixed(1) + " Hz, ζ1 " + zetaPercent.toFixed(1) +
      "%, ζ2 " + zeta2FromZeta1(zetaPercent).toFixed(1) + "%"
    );
  };

  // Balance-tab speed setpoint, live in real time: changing it while
  // the rotor is turning ramps the actual speed to the new value
  // (up or down, through any critical in between) without stopping.
  // Bearing impedance follows the actual speed on every ramp tick;
  // the initial unbalance is never regenerated. While stopped the
  // impedance is recomputed at the setpoint, as before.
  const changeBalanceSpeed = (newSpeed: number) => {
    if (newSpeed === speed) return;
    setSpeed(newSpeed);
    speedRef.current = newSpeed;
    if (phaseRef.current === "stopped") {
      rotor.updateBearingStiffness(
        mountStiffness / 100.0,
        (newSpeed * 2.0 * Math.PI) / 60.0,
      );
      if (jobStarted) {
        addLogItem("Speed changed to " + Math.round(newSpeed) + " rpm");
        const line = flexibleLogLine(newSpeed);
        if (line) addLogItem(line);
      }
      refresh();
      return;
    }
    // Running (including coasting down after Stop): the new
    // setpoint takes over from here. A setpoint change from
    // at-speed or coast-down is not a new start, so no TIME_START
    // charge; one during the initial run-up keeps that charge.
    if (
      phaseRef.current === "at-speed" ||
      phaseRef.current === "coasting-down"
    ) {
      chargeStartTimeRef.current = false;
    }
    setRunning(true);
    setDrawMasses(false);
    const nextPhase = phaseForSetpoint(actualSpeedRef.current, newSpeed);
    setPhase(nextPhase);
    phaseRef.current = nextPhase;
    if (rampTimer.current) clearInterval(rampTimer.current);
    if (nextPhase !== "at-speed") {
      rampTimer.current = setInterval(rampTick, 100);
    }
    // No log line per spinner step: reaching the setpoint logs
    // "Rotor at speed ..." with the readings there.
    refresh();
  };

  // BalSim.addBalancingMass
  const addBalancingMass = () => {
    rotor.addExcentricMass(
      new ExcentricMass(0.0, 0.0, rotor.getWidth() / 2.0, rotor.getRadius()),
    );
    setSelectedMassIndex(rotor.getBalancingMassList().length - 1);
    setDialog({
      maxAx: rotor.getWidth(),
      minRad: RigidRotor.SK_SHAFT_RADIUS,
      maxRad: rotor.getRadius(),
      key: Date.now(),
    });
    refresh();
  };

  // BalSim.updateSelectedMassFromDialog
  const updateSelectedMassFromDialog = (mass: ExcentricMass) => {
    rotor.removeExcentricMass(rotor.getBalancingMassList().length - 1);
    rotor.addExcentricMass(mass);
    setSelectedMassIndex(rotor.getBalancingMassList().length - 1);
    refresh();
  };

  // BalSim.confirmAddMassFromDialog
  const confirmAddMassFromDialog = () => {
    setDialog(null);
    clock.addTime(TIME_ADD_MASS);
    addLogItem(
      "Weight added: " +
        rotor.getBalancingMassList()[rotor.getBalancingMassList().length - 1].toString(),
    );
    setJobStarted(true);
    refresh();
  };

  // BalSim.cancelAddMassFromDialog
  const cancelAddMassFromDialog = () => {
    rotor.removeExcentricMass(selectedMassIndex);
    // JList clears its selection when the selected item is removed.
    setSelectedMassIndex(-1);
    setDialog(null);
    refresh();
  };

  // BalSim.deleteBalancingMass
  const deleteBalancingMass = () => {
    const item = rotor.getBalancingMassList()[selectedMassIndex];
    if (!item) return;
    addLogItem("Weight removed, " + item.toString());
    rotor.removeExcentricMass(selectedMassIndex);
    // JList clears its selection when the selected item is removed;
    // Remove with no selection then does nothing (guard above), as the
    // original's caught ArrayIndexOutOfBoundsException does.
    setSelectedMassIndex(-1);
    clock.addTime(TIME_REMOVE_MASS);
    refresh();
  };

  // Start/stop with run-up and coast-down ramp, so passing a critical
  // speed is seen in the readings. Ramp on: 8 s up, 20 s down (matching
  // the simulated 67 s / 244 s job-time charges in proportion). Ramp
  // off: 3 s each way, still not instant.
  const logCriticalCrossings = (prevRpm: number, nextRpm: number) => {
    const { fn1Hz, fn2Hz } = rotor.isOverHung()
      ? (() => {
          const oh = overhungFrequencies(rotor, mountStiffnessRef.current);
          return { fn1Hz: oh.fn1Hz, fn2Hz: oh.fnTiltHz ?? Number.POSITIVE_INFINITY };
        })()
      : naturalFrequencies(
      rotor.getTotalMass(),
      mountStiffnessRef.current,
      rotor.getBearingSeparation(),
      rotorCentreU(rotor),
    );
    for (const [name, fnHz] of [
      ["Fn1", fn1Hz],
      ["Fn2", fn2Hz],
    ] as const) {
      const critRpm = fnHz * 60;
      if (
        (prevRpm < critRpm && nextRpm >= critRpm) ||
        (prevRpm > critRpm && nextRpm <= critRpm)
      ) {
        addLogItem(
          "Passing " + name + " critical speed (" + Math.round(critRpm) + " rpm)",
        );
      }
    }
  };

  const finishRampToSpeed = () => {
    setPhase("at-speed");
    phaseRef.current = "at-speed";
    if (chargeStartTimeRef.current) {
      chargeStartTimeRef.current = false;
      clock.addTime(TIME_START);
    }
    addLogItem(
      "Rotor at speed " +
        Math.round(speedRef.current) +
        " rpm, vibration " +
        updateVibrationData.getVib(0.5),
    );
    const line = flexibleLogLine(speedRef.current);
    if (line) addLogItem(line);
    refresh();
  };

  const finishCoastDown = () => {
    if (rampTimer.current) clearInterval(rampTimer.current);
    if (vibTimer.current) clearInterval(vibTimer.current);
    if (animateTimer.current) clearInterval(animateTimer.current);
    setPhase("stopped");
    phaseRef.current = "stopped";
    setRunning(false);
    if (!pinnedRef.current) {
      setB1Label({ text: "--------", background: "rgb(255,255,255)" });
      setB2Label({ text: "--------", background: "rgb(255,255,255)" });
    }
    setDrawMasses(true);
    setDrawingAngle(0);
    clock.addTime(TIME_STOP);
    addLogItem("Rotor stopped");
    refresh();
  };

  const rampTick = () => {
    const prev = actualSpeedRef.current;
    const step = nextActualSpeed({
      actualRpm: prev,
      targetRpm: speedRef.current,
      phase: phaseRef.current,
      rampEnabled: rampEnabledRef.current,
      rampRate: rampRateRef.current,
      dtSeconds: 0.1,
    });
    const next = step.nextRpm;
    actualSpeedRef.current = next;
    setActualSpeed(next);
    if (next > 0) {
      rotor.updateBearingStiffness(
        mountStiffnessRef.current / 100.0,
        (next * 2.0 * Math.PI) / 60.0,
      );
    }
    logCriticalCrossings(prev, next);
    if (step.reachedTarget) {
      if (rampTimer.current) clearInterval(rampTimer.current);
      finishRampToSpeed();
    } else if (step.stopped) {
      finishCoastDown();
    }
  };

  const startRotor = () => {
    setPinned(null);
    pinnedRef.current = null;
    setRunning(true);
    setDrawMasses(false);
    setDrawingAngle(0);
    chargeStartTimeRef.current = true;
    const startPhase = phaseForSetpoint(actualSpeedRef.current, speed);
    setPhase(startPhase);
    phaseRef.current = startPhase;
    if (vibTimer.current) clearInterval(vibTimer.current);
    vibTimer.current = setInterval(() => updateVibrationData.actionPerformed(), 300);
    if (animateTimer.current) clearInterval(animateTimer.current);
    animateTimer.current = setInterval(() => {
      setDrawingAngle(
        (prev) =>
          (prev +
            (Math.PI /
              (30.0 - Math.max(actualSpeedRef.current, 60) * 0.0025)) *
              turningSenseRef.current) %
          (Math.PI * 2),
      );
    }, 20);
    if (rampTimer.current) clearInterval(rampTimer.current);
    rampTimer.current = setInterval(rampTick, 100);
    setJobStarted(true);
    setFinishEnabled(true);
    addLogItem("Rotor start command");
    refresh();
  };

  const stopRotor = () => {
    setPhase("coasting-down");
    phaseRef.current = "coasting-down";
    if (rampTimer.current) clearInterval(rampTimer.current);
    rampTimer.current = setInterval(rampTick, 100);
    addLogItem("Rotor stop command");
    refresh();
  };

  // Pin/unpin the vibration readings, like an analyzer capture. Pinned
  // values survive stopping; Start releases the pin.
  const togglePin = () => {
    if (pinned) {
      setPinned(null);
      pinnedRef.current = null;
      if (phaseRef.current !== "stopped") {
        updateVibrationData.actionPerformed();
      }
    } else if (phaseRef.current !== "stopped") {
      const capture = { b1: b1Label, b2: b2Label };
      setPinned(capture);
      pinnedRef.current = capture;
    }
    refresh();
  };

  // BalSim.changeVibrationType
  const changeVibrationType = (index: number) => {
    setVibType(index);
    setVibUnit(DEFAULT_VIB_UNIT[index] ?? 0);
  };

  // Finish: in-app report dialog with PDF download (replaces the
  // original external report page).
  const showReport = () => {
    const weights = rotor.getBalancingMassList().map((m) => m.toString());
    const finalVibration = updateVibrationData.getVib(0.0);
    const finalIso = updateVibrationData.getVibIso(0.0);
    const savedMasses = [...rotor.getBalancingMassList()];
    while (rotor.getBalancingMassList().length > 0) {
      rotor.removeExcentricMass(0);
    }
    const initialVibration = updateVibrationData.getVib(0.0);
    const initialIso = updateVibrationData.getVibIso(0.0);
    for (const m of savedMasses) rotor.addExcentricMass(m);
    setReportData({
      generatedAt: new Date().toLocaleString(),
      mounting: rotor.isOverHung() ? "Overhung" : "Between bearings",
      speedRpm: speed,
      geometry:
        "radius " + (rotor.getRadius() * 100).toFixed(0) + " cm, width " +
        (rotor.getWidth() * 100).toFixed(0) + " cm, bearing separation " +
        (rotor.getBearingSeparation() * 100).toFixed(0) +
        " cm, axial position " + (rotor.getAxialPosition() * 100).toFixed(0) + " cm",
      systemProperties: rotorMassText,
      initialVibration,
      initialIso,
      finalVibration,
      finalIso,
      weights,
      elapsedTime: clock.getElapsedTime(),
      log,
    });
    refresh();
  };

  const masses = rotor.getBalancingMassList();

  // LogTextArea.append autoscroll: follow only when log text is appended,
  // not on every render (clock/vibration re-renders must not yank scroll).
  const logRef = useRef<HTMLTextAreaElement | null>(null);
  const prevLogLength = useRef(0);
  useEffect(() => {
    if (log.length > prevLogLength.current && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
    prevLogLength.current = log.length;
  }, [log]);

  const geometryRow = (
    label: string,
    y: number,
    sliderValue: number,
    range: { min: number; max: number },
    tfValue: number,
    tooltip: string,
    onChange: (v: number) => void,
  ) => (
    <>
      <div style={abs(20, y, 130, 27)} className="balsim-label">
        {label}
      </div>
      <input
        type="range"
        className="balsim-slider"
        style={abs(150, y, 130, 27)}
        min={range.min}
        max={range.max}
        step={1}
        value={Math.min(range.max, Math.max(range.min, sliderValue))}
        title={tooltip}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <input
        type="text"
        readOnly
        className="balsim-geometry-tf"
        style={abs(280, y, 40, 27)}
        value={groupedNoDecimalFormat(tfValue)}
      />
      <div style={abs(320, y, 30, 27)} className="balsim-label">
        {lengthUnits}
      </div>
    </>
  );

  return (
    <main className="balsim-page">
      <div className="balsim-applet">
        {/* TitlePanel (0,0,670,30) */}
        <div style={{ ...abs(0, 0, 670, 30), background: "rgb(125,151,184)" }}>
          <div
            style={{
              ...abs(10, 0, 250, 30),
              fontFamily: "'DejaVu Sans Condensed','DejaVu Sans',sans-serif",
              fontSize: 20,
              color: "rgb(255,255,255)",
              lineHeight: "30px",
            }}
          >
            Rotor Balancing Simulator
          </div>
          <button
            className="balsim-help-button"
            style={abs(632, 3, 24, 24)}
            title="Balancing help: single-plane, two-plane rigid and flexible (modal) balancing"
            aria-label="Balancing help"
            onClick={() => setHelpOpen(true)}
          >
            ?
          </button>
        </div>

        {/* SketchContainerPanel (10,40,650,260) */}
        <div
          style={{
            ...abs(10, 40, 650, 260),
            background: "rgb(255,255,255)",
            border: "1px solid rgb(0,0,0)",
            borderRadius: 6,
            boxSizing: "border-box",
          }}
        >
          {/* Labels as in the original: Front view left, Side view right */}
          <div style={abs(70, 5, 73)} className="balsim-label">
            Front view
          </div>
          <div style={abs(462, 5, 73)} className="balsim-label">
            Side view
          </div>
          <div style={abs(6, 21, 638, 220)}>
            <RotorSketch
              rotor={rotor}
              drawMasses={drawMasses}
              selectedMassIndex={selectedMassIndex}
              drawingAngle={drawingAngle}
              turningSense={turningSense}
              flex={
                showFlex && phase !== "stopped"
                  ? rotor.isOverHung()
                    ? (() => {
                        const oh = overhungFlexAmplitude(
                          rotor,
                          actualSpeed / 60.0,
                          {
                            overhung: true,
                            mountStiffnessSlider: mountStiffness,
                            zeta1: zetaPercent / 100.0,
                          },
                        );
                        return {
                          mode1Amp: oh.amp,
                          mode1PhaseDeg: oh.phaseDeg,
                          mode2Amp: 0,
                          mode2PhaseDeg: 0,
                        };
                      })()
                    : flexAmplitudes(rotor, actualSpeed / 60.0, {
                        overhung: false,
                        mountStiffnessSlider: mountStiffness,
                        zeta1: zetaPercent / 100.0,
                      })
                  : null
              }
            />
          </div>
          {showMassFn && (
            <div
              style={{
                ...abs(10, 243, 630, 15),
                color: "rgb(51,51,51)",
                textAlign: "center",
                fontSize: 10.5,
                whiteSpace: "nowrap",
              }}
            >
              {rotorMassText}
            </div>
          )}
        </div>

        {/* MainTabbedPane (0,300,670,300) */}
        <div style={abs(0, 300, 670, 300)}>
          <div className="balsim-tabs">
            {["Set up", "Balance", "Log and report"].map((title, i) => (
              <button
                key={title}
                className={"balsim-tab" + (tab === i ? " balsim-tab-selected" : "")}
                disabled={running && i !== 1}
                onClick={() => tabbedPaneChanged(i)}
              >
                {title}
              </button>
            ))}
            <div className="balsim-tab-toggles">
              <label className="balsim-toggle">
                <input
                  type="checkbox"
                  checked={showMassFn}
                  onChange={(e) => setShowMassFn(e.target.checked)}
                />
                <span className="balsim-toggle-track" />
                Show system properties
              </label>
              <label
                className="balsim-toggle"
                title="Show the rotor flexing in its mode shapes in the flexible regime"
              >
                <input
                  type="checkbox"
                  checked={showFlex}
                  onChange={(e) => setShowFlex(e.target.checked)}
                />
                <span className="balsim-toggle-track" />
                Flexing
              </label>
            </div>
          </div>
          <div className="balsim-tab-body">
            {tab === 0 && (
              <>
                {/* RotorGeometryPanel (10,10,360,190) */}
                <div className="balsim-titled" style={abs(10, 10, 360, 190)}>
                  <span className="balsim-titled-title">Rotor Geometry</span>
                  <div style={abs(20, 30, 80, 20)} className="balsim-label">
                    Mounting
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(150, 30, 170, 20)}
                    value={rotorType}
                    onChange={(e) => updateRotorType(e.target.selectedIndex)}
                  >
                    <option value={0}>Between bearings</option>
                    <option value={1}>Overhung</option>
                  </select>
                  {geometryRow("Radius", 60, sliders.radius, geometry.radius, tfs.radius, "Rotor radius", updateRadius)}
                  {geometryRow("Width", 90, sliders.width, geometry.width, tfs.width, "Rotor width", updateWidth)}
                  {geometryRow("Bearing separation", 120, sliders.sep, geometry.sep, tfs.sep, "Distance between bearings", updateBearingSeparation)}
                  {geometryRow("Axial position", 150, sliders.axial, geometry.axial, tfs.axial, "Axial position of the rotor relative to left bearing", updateAxialPosition)}
                </div>

                {/* OpConditionsPanel (380,10,280,180) */}
                <div className="balsim-titled" style={abs(380, 10, 280, 215)}>
                  <span className="balsim-titled-title">Operating conditions</span>
                  <div style={abs(20, 30, 150, 26)} className="balsim-label">
                    Operating speed [rpm]
                  </div>
                  <SpinnerInput
                    className="balsim-spinner"
                    style={abs(180, 30, 80, 26)}
                    min={100}
                    max={7200}
                    step={10}
                    value={speed}
                    title="Operating speed in revolutions per minute"
                    ariaLabel="Operating speed in revolutions per minute"
                    onCommit={setSpeed}
                  />
                  <div style={abs(20, 70, 100, 20)} className="balsim-label">
                    Turning sense
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(140, 70, 120, 20)}
                    value={turnSenseIdx}
                    title="Turning sense as viewed from the right"
                    onChange={(e) => changeRotorTurningSense(e.target.selectedIndex)}
                  >
                    <option value={0}>C.W.</option>
                    <option value={1}>C.C.W.</option>
                  </select>
                  <div style={abs(20, 100, 110, 20)} className="balsim-label">
                    Initial unbalance
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(140, 100, 120, 20)}
                    value={unbalanceIdx}
                    title={
                      "Initial unbalance of the rotor. \n\nNote: in an overhung rotor, even a pure static unbalance \nwill cause out-of-phase vibration readings at the bearings."
                    }
                    onChange={(e) => setUnbalanceIdx(e.target.selectedIndex)}
                  >
                    <option value={0}>Static</option>
                    <option value={1}>Dynamic</option>
                  </select>
                  <div style={abs(20, 130, 100, 24)} className="balsim-label">
                    Stiffness
                  </div>
                  <div style={abs(140, 126, 120, 30)}>
                    <input
                      type="range"
                      className="balsim-slider balsim-slider-compact"
                      style={{ width: 120 }}
                      min={0}
                      max={100}
                      step={1}
                      value={mountStiffness}
                      title="Total bearing and foundation stiffness"
                      onChange={(e) => setMountStiffness(e.target.valueAsNumber)}
                    />
                    <div className="balsim-slider-endlabels">
                      <span>Soft</span>
                      <span>Rigid</span>
                    </div>
                  </div>
                {/* Damping zeta row inside Operating conditions,
                    Values are shown with the mass/Fn line, not here. */}
                <div style={abs(0, 158, 280, 44)}>
                  <div style={abs(20, 8, 100, 24)} className="balsim-label">
                    Damping ζ
                  </div>
                  <div style={abs(140, 4, 120, 30)}>
                    <input
                      type="range"
                      className="balsim-slider balsim-slider-compact"
                      style={{ width: 120 }}
                      min={ZETA_MIN_PERCENT}
                      max={ZETA_MAX_PERCENT}
                      step={0.5}
                      value={zetaPercent}
                      title="Modal damping. Low: tall sharp resonance, fast phase change. High: low broad resonance, slow phase change."
                      aria-label="Modal damping zeta"
                      onChange={(e) => setZetaPercent(e.target.valueAsNumber)}
                    />
                    <div className="balsim-slider-endlabels">
                      <span>Low</span>
                      <span>High</span>
                    </div>
                  </div>
                </div>
                </div>

                {/* unitsPanel (10,200,360,60) */}
                <div className="balsim-titled" style={abs(10, 200, 360, 60)}>
                  <span className="balsim-titled-title">Units</span>
                  <div style={abs(30, 20, 60, 24)} className="balsim-label">
                    Length
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(80, 20, 80, 24)}
                    value={lengthUnitsIdx}
                    title="Length units to use"
                    onChange={(e) => changeLengthUnits(e.target.selectedIndex)}
                  >
                    <option value={0}>cm</option>
                    <option value={1}>in</option>
                  </select>
                  <div style={abs(200, 20, 50, 24)} className="balsim-label">
                    Mass
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(240, 20, 80, 24)}
                    value={massUnitsIdx}
                    title="Mass/weight units to use"
                    onChange={(e) => changeMassUnits(e.target.selectedIndex)}
                  >
                    <option value={0}>gram</option>
                    <option value={1}>oz</option>
                  </select>
                </div>

              </>
            )}

            {tab === 1 && (
              <>
                {/* ControlsPanel (10,10,-,170) */}
                <div className="balsim-titled" style={abs(10, 10, 83, 170)}>
                  <span className="balsim-titled-title">Controls</span>
                  <button
                    className="balsim-button"
                    style={{ ...abs(12, 20, 59, 42), background: "rgb(0,164,0)" }}
                    title="Start simulation"
                    disabled={
                      phase === "ramping-up" ||
                      phase === "ramping-down" ||
                      phase === "at-speed"
                    }
                    onClick={startRotor}
                  >
                    Start
                  </button>
                  <button
                    className="balsim-button"
                    style={{ ...abs(12, 68, 59, 42), background: "rgb(164,0,0)" }}
                    title="Stop simulation"
                    disabled={phase === "stopped" || phase === "coasting-down"}
                    onClick={stopRotor}
                  >
                    Stop
                  </button>
                  <label
                    className="balsim-toggle"
                    style={{ ...abs(4, 116, 76, 18), fontSize: 10.5 }}
                    title="Acceleration/deceleration. On: 8 s run-up, 20 s coast-down at 1x rate. Off: 3 s each way."
                  >
                    <input
                      type="checkbox"
                      checked={rampEnabled}
                      onChange={(e) => setRampEnabled(e.target.checked)}
                    />
                    <span className="balsim-toggle-track" />
                    Accel/Decel
                  </label>
                  {rampEnabled && (
                    <>
                      <div
                        style={{ ...abs(4, 134, 76, 14), fontSize: 10.5 }}
                        title="Ramp rate: how fast acceleration/deceleration proceeds. Takes effect immediately, even mid-ramp."
                      >
                        Rate {rampRate.toFixed(1)}x
                      </div>
                      <input
                        type="range"
                        className="balsim-slider"
                        style={abs(4, 148, 76, 18)}
                        min={0.2}
                        max={3}
                        step={0.1}
                        value={rampRate}
                        title="Ramp rate: how fast acceleration/deceleration proceeds. Takes effect immediately, even mid-ramp."
                        aria-label="Acceleration deceleration rate"
                        onChange={(e) => setRampRate(Number(e.target.value))}
                      />
                    </>
                  )}
                </div>

                {/* SpeedPanel (10,180,83,80): live speed setpoint.
                    Changing it while running ramps the actual speed
                    to the new value in real time, up or down. */}
                <div className="balsim-titled" style={abs(10, 180, 83, 90)}>
                  <span className="balsim-titled-title" style={{ top: 0 }}>Speed</span>
                  <SpinnerInput
                    className="balsim-spinner"
                    style={abs(10, 20, 63, 26)}
                    min={100}
                    max={7200}
                    step={10}
                    value={speed}
                    title="Operating speed setpoint in revolutions per minute. Change it any time: while running, the rotor ramps to the new speed in real time."
                    ariaLabel="Operating speed in revolutions per minute"
                    onCommit={changeBalanceSpeed}
                  />
                  <div
                    style={{
                      ...abs(2, 50, 79, 18),
                      textAlign: "center",
                      fontSize: 10.5,
                      fontWeight: phase === "at-speed" ? "bold" : "normal",
                      color:
                        phase === "at-speed" ? "rgb(0,130,0)" : "rgb(51,51,51)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {phase === "stopped" && "rpm"}
                    {phase === "ramping-up" &&
                      Math.round(actualSpeed) + " rpm ↑"}
                    {phase === "at-speed" &&
                      Math.round(actualSpeed) + " rpm ✓"}
                    {(phase === "ramping-down" ||
                      phase === "coasting-down") &&
                      Math.round(actualSpeed) + " rpm ↓"}
                  </div>
                </div>

                {/* BalancingMassPanel (100,10,300,250) */}
                <div className="balsim-titled" style={abs(100, 10, 300, 250)}>
                  <span className="balsim-titled-title">Balancing weights</span>
                  <div
                    className={"balsim-list" + (running ? " balsim-list-disabled" : "")}
                    style={abs(10, 20, 280, 180)}
                    role="listbox"
                    aria-label="Balancing weights"
                    tabIndex={running ? -1 : 0}
                    onKeyDown={(e) => {
                      // JList arrow-key selection
                      if (running || masses.length === 0) return;
                      let next: number | null = null;
                      if (e.key === "ArrowDown") {
                        next = Math.min(masses.length - 1, selectedMassIndex + 1);
                      } else if (e.key === "ArrowUp") {
                        next =
                          selectedMassIndex < 0
                            ? masses.length - 1
                            : Math.max(0, selectedMassIndex - 1);
                      } else if (e.key === "Home") {
                        next = 0;
                      } else if (e.key === "End") {
                        next = masses.length - 1;
                      }
                      if (next !== null) {
                        e.preventDefault();
                        setSelectedMassIndex(next);
                        refresh();
                      }
                    }}
                  >
                    {masses.map((m, i) => (
                      <div
                        key={i}
                        role="option"
                        aria-selected={i === selectedMassIndex}
                        className={
                          "balsim-list-item" +
                          (i === selectedMassIndex ? " balsim-list-item-selected" : "")
                        }
                        onClick={() => {
                          if (!running) {
                            setSelectedMassIndex(i);
                            refresh();
                          }
                        }}
                      >
                        {m.toString()}
                      </div>
                    ))}
                  </div>
                  <button
                    className="balsim-button"
                    style={abs(50, 210, 90, 25)}
                    disabled={running}
                    onClick={addBalancingMass}
                  >
                    Add...
                  </button>
                  <button
                    className="balsim-button"
                    style={abs(160, 210, 90, 25)}
                    disabled={running}
                    onClick={deleteBalancingMass}
                  >
                    Remove
                  </button>
                </div>

                {/* Vibration measurement panel (410,10,250,160) */}
                <div className="balsim-titled" style={abs(410, 10, 250, 160)}>
                  <span className="balsim-titled-title">Vibration measurement</span>
                  <div
                    style={{
                      ...abs(40, 20, 60, 20),
                      fontFamily: "'DejaVu Sans',sans-serif",
                      fontWeight: "bold",
                      fontSize: 14,
                      textAlign: "center",
                    }}
                  >
                    Left
                  </div>
                  <div
                    style={{
                      ...abs(150, 20, 60, 20),
                      fontFamily: "'DejaVu Sans',sans-serif",
                      fontWeight: "bold",
                      fontSize: 14,
                      textAlign: "center",
                    }}
                  >
                    Right
                  </div>
                  <div
                    className="balsim-vib-label"
                    style={{
                      ...abs(20, 40, 100, 30),
                      background: (pinned?.b1 ?? b1Label).background,
                    }}
                  >
                    {(pinned?.b1 ?? b1Label).text}
                  </div>
                  <div
                    className="balsim-vib-label"
                    style={{
                      ...abs(130, 40, 100, 30),
                      background: (pinned?.b2 ?? b2Label).background,
                    }}
                  >
                    {(pinned?.b2 ?? b2Label).text}
                  </div>
                  <button
                    className={
                      "balsim-button" + (pinned ? " balsim-pin-active" : "")
                    }
                    style={{
                      ...abs(178, -7, 62, 20),
                      lineHeight: "18px",
                      padding: "0 6px",
                    }}
                    title="Pin the current vibration values like an analyzer capture. Pinned values stay after stopping; Start releases the pin."
                    disabled={phase === "stopped" && !pinned}
                    onClick={togglePin}
                  >
                    {pinned ? "Unpin" : "Pin"}
                  </button>
                  <div style={abs(20, 90, 80, 20)} className="balsim-label">
                    Measure
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(100, 90, 130, 20)}
                    value={vibType}
                    onChange={(e) => changeVibrationType(e.target.selectedIndex)}
                  >
                    <option value={0}>Velocity</option>
                    <option value={1}>Displacement</option>
                  </select>
                  <div style={abs(20, 120, 80, 20)} className="balsim-label">
                    Units
                  </div>
                  <select
                    className="balsim-combo"
                    style={abs(100, 120, 130, 20)}
                    value={vibUnit}
                    onChange={(e) => setVibUnit(e.target.selectedIndex)}
                  >
                    {(vibType === 0 ? VELOCITY_UNITS : DISPLACEMENT_UNITS).map((u, i) => (
                      <option key={u} value={i}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ClockPanel (410,180,250,80) */}
                <div className="balsim-titled" style={abs(410, 180, 250, 80)}>
                  <span className="balsim-titled-title">Elapsed time</span>
                  <div
                    style={{
                      ...abs(12, 20, 226, 41),
                      fontFamily: "'DejaVu Sans',sans-serif",
                      fontSize: 24,
                      textAlign: "center",
                      lineHeight: "41px",
                    }}
                  >
                    {clockLabel}
                  </div>
                </div>
              </>
            )}

            {tab === 2 && (
              <>
                {/* LogPanel: LogTextArea + FinishButton */}
                <textarea
                  className="balsim-log"
                  style={abs(12, 10, 636, 200)}
                  readOnly
                  value={log}
                  ref={logRef}
                />
                <button
                  className="balsim-button balsim-finish-button"
                  style={abs(225, 218, 219, 25)}
                  title="Finish the balancing job and view the report"
                  disabled={!finishEnabled}
                  onClick={showReport}
                >
                  Finish and get report
                </button>
              </>
            )}
          </div>
        </div>

        {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}

        {reportData && (
          <ReportDialog data={reportData} onClose={() => setReportData(null)} />
        )}

        {dialog && (
          <MassAddDialog
            key={dialog.key}
            maxAx={dialog.maxAx}
            minRad={dialog.minRad}
            maxRad={dialog.maxRad}
            onUpdateMass={updateSelectedMassFromDialog}
            onConfirm={confirmAddMassFromDialog}
            onCancel={cancelAddMassFromDialog}
            onClose={() => setDialog(null)}
          />
        )}

        {warningOpen && (
          <div
            className="balsim-dialog-overlay"
            onKeyDown={(e) => {
              // JOptionPane: Escape closes the dialog (-1 = reset path);
              // Enter activates the default button (Yes) unless focus is
              // on another button, whose native Enter handling applies.
              if (
                e.key === "Enter" &&
                !(e.target instanceof HTMLButtonElement)
              ) {
                e.preventDefault();
                warningAnswerYesOrClose();
                return;
              }
              dialogKeyDown(e, warningDialogRef, warningAnswerYesOrClose);
            }}
          >
            <div
              className="balsim-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-label="Warning"
              ref={warningDialogRef}
            >
              <div className="balsim-dialog-title">
                <span>Warning</span>
                <button
                  className="balsim-dialog-close"
                  aria-label="Close"
                  onClick={warningAnswerYesOrClose}
                >
                  ×
                </button>
              </div>
              <div className="balsim-dialog-body">
                <p style={{ whiteSpace: "pre-line", margin: "4px 0 14px" }}>
                  {
                    "Returning to set-up will erase your progress \n and generate a new initial unbalance for the rotor. \n\nAre you sure you want to return?"
                  }
                </p>
                <div className="balsim-dialog-buttons">
                  <button
                    className="balsim-button"
                    style={{ width: 80 }}
                    autoFocus
                    onClick={warningAnswerYesOrClose}
                  >
                    Yes
                  </button>
                  <button
                    className="balsim-button"
                    style={{ width: 80 }}
                    onClick={warningAnswerNo}
                  >
                    No
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
