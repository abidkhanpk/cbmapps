// Real-time speed setpoint changes while running: ramp up, ramp
// down to a non-zero setpoint, reversal mid-ramp, coast to stop.
import { describe, expect, it } from "vitest";
import {
  nextActualSpeed,
  phaseForSetpoint,
  type RotorPhase,
} from "../lib/speedRamp";

function runToTarget(
  actual: number,
  target: number,
  rampEnabled: boolean,
  rampRate = 1.0,
): { seconds: number; speeds: number[] } {
  let phase: RotorPhase = phaseForSetpoint(actual, target);
  const speeds: number[] = [];
  let ticks = 0;
  while (phase !== "at-speed" && ticks < 10000) {
    const step = nextActualSpeed({
      actualRpm: actual,
      targetRpm: target,
      phase,
      rampEnabled,
      rampRate,
      dtSeconds: 0.1,
    });
    actual = step.nextRpm;
    speeds.push(actual);
    ticks++;
    if (step.reachedTarget) phase = "at-speed";
  }
  return { seconds: ticks / 10, speeds };
}

describe("speed ramp / real-time setpoint", () => {
  it("phase follows setpoint direction", () => {
    expect(phaseForSetpoint(1800, 3600)).toBe("ramping-up");
    expect(phaseForSetpoint(3600, 1800)).toBe("ramping-down");
    expect(phaseForSetpoint(1800, 1800)).toBe("at-speed");
  });

  it("run-up from rest reaches setpoint in the ramp duration", () => {
    const off = runToTarget(0, 1800, false);
    expect(off.seconds).toBeCloseTo(3.0, 1);
    expect(off.speeds[off.speeds.length - 1]).toBe(1800);
    const on = runToTarget(0, 1800, true);
    expect(on.seconds).toBeCloseTo(8.0, 1);
  });

  it("speed increase while running ramps up without stopping", () => {
    const up = runToTarget(1800, 3600, false);
    expect(up.speeds[0]).toBeGreaterThan(1800);
    expect(up.seconds).toBeCloseTo(1.5, 1);
    expect(up.speeds[up.speeds.length - 1]).toBe(3600);
  });

  it("speed decrease while running ramps down to the setpoint, not to zero", () => {
    const down = runToTarget(3600, 1800, false);
    expect(down.speeds[0]).toBeLessThan(3600);
    expect(Math.min(...down.speeds)).toBe(1800);
    // Decel rate scales with actual speed, so halving speed takes
    // duration * ln(2): 3 s off, 20 s on.
    expect(down.seconds).toBeCloseTo(2.1, 1);
    const slow = runToTarget(3600, 1800, true);
    expect(slow.seconds).toBeCloseTo(13.9, 1);
  });

  it("small spinner steps settle on the next tick", () => {
    const step = nextActualSpeed({
      actualRpm: 1800,
      targetRpm: 1810,
      phase: "ramping-up",
      rampEnabled: false,
      rampRate: 1.0,
      dtSeconds: 0.1,
    });
    expect(step.nextRpm).toBe(1810);
    expect(step.reachedTarget).toBe(true);
  });

  it("reversing the setpoint mid-ramp heads back down", () => {
    // Halfway up to 3600, setpoint dropped to 1200.
    const phase = phaseForSetpoint(2700, 1200);
    expect(phase).toBe("ramping-down");
    const back = runToTarget(2700, 1200, false);
    expect(back.speeds[0]).toBeLessThan(2700);
    expect(back.speeds[back.speeds.length - 1]).toBe(1200);
  });

  it("coast-down decays exponentially to standstill", () => {
    let actual = 1800;
    let ticks = 0;
    let stopped = false;
    while (!stopped && ticks < 10000) {
      const step = nextActualSpeed({
        actualRpm: actual,
        targetRpm: 1800,
        phase: "coasting-down",
        rampEnabled: true,
        rampRate: 1.0,
        dtSeconds: 0.1,
      });
      actual = step.nextRpm;
      stopped = step.stopped;
      ticks++;
    }
    expect(actual).toBe(0);
    expect(ticks / 10).toBeGreaterThan(15);
    expect(ticks / 10).toBeLessThan(30);
  });

  it("rate slider scales ramp speed", () => {
    const fast = runToTarget(0, 1800, true, 3.0);
    expect(fast.seconds).toBeLessThan(3.0);
    const slow = runToTarget(0, 1800, true, 0.2);
    expect(slow.seconds).toBeCloseTo(40.0, 0);
  });
});
