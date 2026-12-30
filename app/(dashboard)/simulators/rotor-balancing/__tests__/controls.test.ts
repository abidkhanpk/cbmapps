// Headless regression checks for control value retention.
// Root cause of the reported bug: React controlled <select value={index}>
// whose <option> elements had no value attribute (option value = label
// text), so the bound index matched no option and the control visually
// reverted to the first entry while state had changed elsewhere.
// Java source: BalSim.initComponents combo models + getSelectedIndex()
// listeners (updateRotorType, changeRotorTurningSense, changeLengthUnits,
// changeMassUnits, changeVibrationType).
// Converted from the standalone port's scripts/test-controls.mjs; the
// checks are unchanged, only the file paths moved with the module.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = readFileSync(
  new URL("../client/BalSimApp.tsx", import.meta.url),
  "utf8",
);
const spinner = readFileSync(
  new URL("../components/SpinnerInput.tsx", import.meta.url),
  "utf8",
);

describe("BalSim control value retention", () => {
  it("every combo option carries an explicit numeric value", () => {
    const options = app.match(/<option[^>]*>/g) ?? [];
    expect(options.length).toBeGreaterThanOrEqual(13);
    expect(options.every((o) => /value=\{/.test(o))).toBe(true);
  });

  it("no defaultValue anywhere in the app", () => {
    expect(app.includes("defaultValue")).toBe(false);
  });

  it("speed uses SpinnerInput (speed spinner 1800 default, 100-7200 (lowered for flexible cases))", () => {
    expect(app.includes("<SpinnerInput")).toBe(true);
    expect(app.includes("min={100}")).toBe(true);
  });

  it("spinner typing does not commit on change (JSpinner commitEdit timing)", () => {
    expect(spinner.includes("onChange={(e) => setText(e.target.value)}")).toBe(
      true,
    );
  });

  it("spinner commits on blur and Enter", () => {
    expect(spinner.includes("onBlur={commitText}")).toBe(true);
    expect(spinner.includes('e.key === "Enter"')).toBe(true);
  });
});
