// Report PDF generation and ramp/pin/report UI wiring checks.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildReportPdf,
  reportLines,
  type BalancingReportData,
} from "../lib/reportPdf";

const data: BalancingReportData = {
  generatedAt: "30 Dec 2026, 21:45",
  mounting: "Between bearings",
  speedRpm: 1500,
  geometry: "radius 50 cm, width 77 cm, bearing separation 193 cm, axial position 63 cm",
  systemProperties:
    "Rotor mass: 314.8 kg · Fn1 25.3 Hz (1521 rpm) · Fn2 30.5 Hz (1829 rpm) · ζ1 3.5% · ζ2 5.3%",
  initialVibration: "Left: 9.10 @ 40° mm/s rms, Right: 8.20 @ 55° mm/s rms",
  initialIso: "Left: zone D, Right: zone D",
  finalVibration: "Left: 0.90 @ 120° mm/s rms, Right: 0.70 @ 200° mm/s rms",
  finalIso: "Left: zone A, Right: zone A",
  weights: ["120 g @ 210°, Ax.pos=30 cm, r=50 cm"],
  elapsedTime: "01h 12m 30s",
  log: "00h 00m 00s Balance job started!\n00h 01m 07s Rotor at speed\n",
};

describe("balancing report", () => {
  it("report lines carry summary, weights and log", () => {
    const text = reportLines(data).join("\n");
    expect(text.includes("Rotor Balancing Report")).toBe(true);
    expect(text.includes("Initial vibration:")).toBe(true);
    expect(text.includes("Final ISO zones:")).toBe(true);
    expect(text.includes("120 g @ 210")).toBe(true);
    expect(text.includes("Balance job started!")).toBe(true);
  });

  it("builds a valid-looking PDF blob", async () => {
    const blob = buildReportPdf(data);
    expect(blob.type).toBe("application/pdf");
    const text = await blob.text();
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.includes("/Type /Catalog")).toBe(true);
    expect(text.includes("Rotor Balancing Report")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    // zeta transliterated for PDF text
    expect(text.includes("zeta1 3.5%")).toBe(true);
  });

  it("UI wiring: ramp toggle, pin, report dialog, no external report", () => {
    const app = readFileSync(
      new URL("../client/BalSimApp.tsx", import.meta.url),
      "utf8",
    );
    expect(app.includes("Show system properties")).toBe(true);
    expect(app.includes("Accel/Decel")).toBe(true);
    expect(app.includes("ramping-up")).toBe(true);
    expect(app.includes("coasting-down")).toBe(true);
    expect(app.includes("Passing ")).toBe(true);
    expect(app.includes("togglePin")).toBe(true);
    expect(app.includes("Unpin")).toBe(true);
    expect(app.includes("ReportDialog")).toBe(true);
    expect(app.includes("onlinevib")).toBe(false);
    expect(app.includes(">Stiffness<") || app.includes("Stiffness\n")).toBe(true);
  });
});
