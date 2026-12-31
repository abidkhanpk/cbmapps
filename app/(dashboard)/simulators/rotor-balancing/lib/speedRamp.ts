// Speed ramp for the Rotor Balancing Simulator: run-up, coast-down
// to stop, and real-time setpoint changes while running. The speed
// spinner is a live setpoint, like a drive speed reference: changing
// it while the rotor is turning ramps the actual speed to the new
// value (up or down) instead of requiring a stop first.
//
// Rates follow the Accel/Decel toggle: on = 8 s run-up / 20 s
// coast-down at 1x Rate, off = 3 s each way. Driven changes (to a
// non-zero setpoint) ramp linearly; coast-down to stop decays
// exponentially, as an undriven rotor does.

export type RotorPhase =
  | "stopped"
  | "ramping-up"
  | "ramping-down"
  | "at-speed"
  | "coasting-down";

export interface RampStep {
  nextRpm: number;
  // True when this step lands exactly on the setpoint.
  reachedTarget: boolean;
  // True when a coast-down reaches standstill.
  stopped: boolean;
}

export function nextActualSpeed(args: {
  actualRpm: number;
  targetRpm: number;
  phase: RotorPhase;
  rampEnabled: boolean;
  rampRate: number;
  dtSeconds: number;
}): RampStep {
  const { actualRpm, targetRpm, phase, rampEnabled, rampRate, dtSeconds } =
    args;
  if (phase === "ramping-up" || phase === "ramping-down") {
    if (actualRpm === targetRpm) {
      return { nextRpm: targetRpm, reachedTarget: true, stopped: false };
    }
    const accelerating = targetRpm > actualRpm;
    const duration =
      (rampEnabled ? (accelerating ? 8 : 20) : 3) / rampRate;
    const rateRpmPerSec =
      Math.max(actualRpm, targetRpm) / duration;
    const step = rateRpmPerSec * dtSeconds;
    const nextRpm = accelerating
      ? Math.min(targetRpm, actualRpm + step)
      : Math.max(targetRpm, actualRpm - step);
    return {
      nextRpm,
      reachedTarget: nextRpm === targetRpm,
      stopped: false,
    };
  }
  if (phase === "coasting-down") {
    const duration = (rampEnabled ? 20 : 3) / rampRate;
    let nextRpm = actualRpm * Math.exp(-dtSeconds / (duration / 3.5));
    if (nextRpm < 15) nextRpm = 0;
    return { nextRpm, reachedTarget: false, stopped: nextRpm === 0 };
  }
  return { nextRpm: actualRpm, reachedTarget: false, stopped: false };
}

// Phase after a setpoint change, given where the rotor actually is.
export function phaseForSetpoint(
  actualRpm: number,
  targetRpm: number,
): RotorPhase {
  if (actualRpm === targetRpm) return "at-speed";
  return targetRpm > actualRpm ? "ramping-up" : "ramping-down";
}
