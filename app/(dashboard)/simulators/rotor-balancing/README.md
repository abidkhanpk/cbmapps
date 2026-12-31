# Rotor Balancing Simulator (BalSim)

Exact port of the BalSim Java applet, made from the REA/Vineflower
decompiled sources. Behaviour was ported from that code, not redesigned.
Port by ABSONS Technologies.

This module lives inside CBMApps at
`app/(dashboard)/simulators/rotor-balancing/` and is served, behind the
dashboard login, at `/simulators/rotor-balancing`. It was moved here
from the standalone Next.js port; the only changes in the move were
relative imports, CSS scoping (`.balsim-page`, so the applet chrome
cannot restyle the rest of CBMApps), BigInt literals rewritten in
`BigInt()` constructor form in `lib/JavaRandom.ts` (this repo's
tsconfig targets ES5, which rejects the literals; values identical),
and converting its checks to this repo's Vitest setup.

## Run

From the repo root, as for the rest of CBMApps:

```bash
npm install
npm run dev        # then open /simulators/rotor-balancing
```

## Tests

```bash
npm run test:rotor-balancing
```

Physics checks (hand-computed values from the Java formulas), control
value-retention regression checks, and flexible-branch checks (Fn
calibration, branch check, modal peak/phase, boundary continuity with
the rigid branch), in `__tests__/`.

## Structure

- `page.tsx` — server entry: metadata and the scoped stylesheet.
- `client/BalSimApp.tsx` — port of `BalSim.java`: 670x600 applet area,
  AbsoluteConstraints coordinates, tabs (Set up / Balance / Log and
  report), start/stop flow, log, report URL construction.
- `components/RotorSketch.tsx` — port of `RigidRotor$RotorSketch.java`
  `paint()` and drawing helpers onto a 638x220 canvas.
- `components/MassAddDialog.tsx` — port of `MassAddDialog.java`.
- `components/SpinnerInput.tsx` — JSpinner-style number editor
  (text editing, commit on Enter/focus loss, revert if invalid or
  out of range, live arrow stepping within the model bounds).
- `components/dialogKeyboard.ts` — modal dialog keyboard handling
  (Tab focus trap, Escape = window-close action).
- `lib/RigidRotor.ts` — geometry/clamping, rotor mass, initial
  unbalance (G16 static/dynamic), bearing stiffness, vibration model.
- `lib/Complex.ts`, `lib/ExcentricMass.ts` — polar complex arithmetic
  and eccentric mass, incl. static display-unit state.
- `lib/UpdateVibrationData.ts` — unit conversion factors, ISO zones,
  Left/Right label text and colours, report strings.
- `lib/UpdateClock.ts` — elapsed clock with simulated job-time
  additions (start 67 s, stop 244 s, add mass 610 s, remove 590 s).
- `lib/JavaRandom.ts` — java.util.Random (48-bit LCG, nextDouble,
  nextGaussian) so noise/unbalance statistics match the original.
- `lib/DecimalFormat.ts` — the DecimalFormat patterns used by the
  applet, with Java HALF_EVEN rounding.
- `styles/balsim.css` — Nimbus look-and-feel approximated in CSS,
  scoped to `.balsim-page`.
- `lib/flexibleRotor.ts` — flexible-rotor branch (see below).
- `components/HelpDialog.tsx` — "?" help: single-plane, two-plane
  rigid, and flexible/modal balancing.
- `__tests__/physics.test.ts` — mechanical physics verification.
- `__tests__/controls.test.ts` — control value-retention regression.
- `__tests__/flexible.test.ts` — flexible model verification.

## Flexible-rotor extension (Dec 30, 2026)

Added on top of the exact port, behind an explicit branch check so the
tested rigid behaviour is undisturbed: at or below 0.80 * Fn1, and
always for overhung mounting, the original rigid code path runs
exactly as ported. Beyond 0.80 * Fn1 (centre-hung only), a
two-degree-of-freedom modal model applies: bearing-plane masses on
mount springs (Mount stiffness slider, logarithmic 25:1 stiffness
range) coupled by shaft stiffness (bearing separation, 1/L^3). Mode 1
is in-phase at the bearings, mode 2 out-of-phase; these are lumped
bearing-plane modes, not shaft bending shapes. Fn1/Fn2 are shown with
the rotor mass under the diagram (one toggle for the whole line);
default rotor at slider 50 gives Fn1 50 Hz, Fn2 90 Hz, so the default
setup stays rigid. Larger rotor mass and/or softer mount bring one or
both modes below 40 Hz. Modal factors blend from exactly 1 at
0.80 * Fn to the standard unbalance response at Fn (peak 1/(2*zeta),
phase -90 degrees at Fn, approaching -180 degrees above). Damping
zeta is set by the Flexible rotor slider (Low-High, 1%-15%, default
8%, Set up only); zeta2 = 1.5 * zeta1, both values shown on the
mass/Fn line. The Balance-tab speed spinner is a live setpoint:
changing it while running ramps the actual speed to the new value
in real time, up or down through any critical in between, without
erasing the job or regenerating the initial unbalance; bearing
impedance follows the actual speed on every ramp tick. The sketch shows the rotor body itself flexing
(mode 1 arch, mode 2 S-shape, oscillating at modal phase; Flexing
toggle). The animation is a resonance-zone mode-shape display: it
fades in from 0.80 * Fn, peaks at Fn, and fades to zero at the
upper zone edge max(1.20, 1 + zeta) * Fn, with a visibility floor
so the S-shape shows at Fn2 even for static unbalance (which
physically barely excites mode 2), scaled by residual unbalance so
a corrected rotor stops flexing. Readings use the true modal force
split throughout.
Overhung flexible physics: disc translation + tilt model, default
Fn1 40 Hz, tilt critical shown only for a wide rotor (thin disc has
none under gyroscopic stiffening).

Run-up/coast-down ramp (Accel/Decel toggle in Controls): on =
8 s run-up, 20 s exponential coast-down; off = 3 s each way, Rate
slider 0.2x-3.0x live. Real-time setpoint changes while running use
the same ramp (lib/speedRamp.ts). Readings follow actual speed,
critical-speed crossings are logged, and actual rpm is shown with
up/down/at-speed indication. The Pin button captures Left/Right values like an
analyzer; pinned values survive stopping, Start releases the pin.
Finish opens an in-app report dialog (summary, weights, log) with a
PDF download generated in the browser (`lib/reportPdf.ts`, no library
dependency), replacing the original external report page.

## Fidelity notes

Ported exactly, including original quirks:

- Physics: force phasor m*r*omega^2, lever-rule bearing split (overhung
  phase flip), bearing impedance magnitude 0.5-1.0 * M * omega^2 and
  angle 70-10 degrees by mount-stiffness slider, velocity = displacement
  * omega at +90 degrees, Gaussian measurement noise sigma 5% refreshed
  every 300 ms, report computed with noise factor 0.
- Initial unbalance regenerated on entering the Balance tab until the
  job is started (Start or first confirmed weight); re-clicking the
  already-selected tab does nothing (JTabbedPane fires only on change).
  Returning to Set up after the job started switches to the Set up
  panel and asks the original warning question over it: Yes (or
  closing/Escape, JOptionPane -1) erases progress, No returns to the
  Balance tab with the masses drawn again. Enter activates Yes, the
  JOptionPane default button.
- Add-weight dialog live-updates the selected mass on every committed
  spinner change (typed text commits on Enter/focus loss and reverts
  if invalid or out of range, as JSpinner does; the speed spinner
  behaves the same); closing it with the window X or Escape keeps the
  mass (original DISPOSE_ON_CLOSE without cancel); Cancel removes it.
  Removing/cancelling a weight clears the list selection, as JList
  does, and Remove with no selection does nothing.
- Log timestamps are taken at the moment each item is logged, so
  simulated-time additions apply exactly where the Java call order
  puts them ("Rotor start command" and "Weight removed" exclude their
  additions; "Rotor at speed", "Weight added" and "Rotor stopped"
  include theirs).
- Rotor-type change syncs axial/bearing sliders with the original
  hard-coded *100 factor and does not refresh the geometry text fields.
- "Front view" label sits over the side-view drawing and "Side view"
  over the front-view drawing, as in the original layout.
- Report opens
  `http://onlinevib.yolasite.com/balancing-simulator-report.php?...`
  in the same tab with the original query format (`*opspeed=`,
  `*finalvib=`, `*finalvibiso=`, `*initvib=`, `*initvibiso=`,
  `*totaltime=`, spaces as `&nbsp;`, degree signs as `&deg;`), after
  removing all balancing weights to recompute initial vibration.
- Sketch colours, ISO zone colours (AWT green/yellow/orange/red),
  animation step `pi / (30 - rpm * 0.0025)` every 20 ms, turning-sense
  arrow, sensor blocks shown only while running, masses drawn
  translucent (alpha 128) with back/front side-view ordering.

## Deviations (web platform)

- Nimbus look-and-feel is approximated in CSS (gradients, etched titled
  borders, tab strip); exact Swing widget rendering is not possible in
  a browser. Layout coordinates, sizes, labels, tooltips, defaults and
  ranges are the original values.
- The applet host check in `BalSim.init()` (only runs from localhost,
  otherwise redirects and exits) is not ported; it would make the web
  app unusable anywhere else.
- Fonts: DejaVu Sans / DejaVu Sans Condensed named as in the source,
  falling back to system sans where DejaVu is not installed.
- Spinners are number inputs with the original min/max/step models
  and JSpinner commit semantics (see above); sliders are range inputs
  snapping to integer ticks as in Swing. Spinner display formatting
  (grouping/decimal places per locale) is not reproduced; values show
  in plain decimal form.
- The dimension-line drawing (`RotorSketch.drawDimensions`) is not
  ported because its `DrawDimension` field is never set anywhere in the
  applet, so it never draws.
- `Main.java` (leftover test stub) and `System.out.println` debug lines
  are not ported, except the "Mass not added/removed" console messages.

## Control-retention fix (2026-12-30)

Abid reported controls not retaining values. Root cause: React controlled
`<select value={selectedIndex}>` elements whose `<option>` children had no
`value` attribute, so each option's value was its label text and the bound
index matched no option; the control visually reverted to the first entry
while state (and dependent displays) had changed. Fixed by giving every
option its index value, tracing BalSim.initComponents combo models and the
getSelectedIndex() listeners: updateRotorType (Mounting),
changeRotorTurningSense (Turning sense), InitialUnbalanceComboBox read in
tabbedPaneChanged, changeLengthUnits / changeMassUnits (Units),
changeVibrationType + VibrationUnitsComboBox model swap.

Operating speed now uses the same JSpinner-style editor as the dialog
(BalSim.customInit SpinnerNumberModel(1800.0, 600.0, 7200.0, 1.0)): typing
commits on Enter/focus loss and reverts if invalid or out of range, spinner
buttons/arrow keys step immediately with no step past the model bounds
(MassAddDialog.customInit models likewise). Previously the speed field
clamped on every keystroke, so a new value could not be typed.
MassAddDialog.confirmMass reads the latest committed spinner values so a
value committed on focus loss just before clicking OK is not overwritten.

Regression check: `npm run test:rotor-balancing`.
