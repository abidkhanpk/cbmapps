"use client";

// Detailed balancing help for the Rotor Balancing Simulator: single-plane,
// two-plane rigid, and flexible (modal) balancing, written for this
// simulator's controls and model. Opened from the "?" title-bar button.
import { useEffect, useRef } from "react";
import { dialogKeyDown } from "./dialogKeyboard";

export default function HelpDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      className="balsim-dialog-overlay"
      onKeyDown={(e) => dialogKeyDown(e, dialogRef, onClose)}
    >
      <div
        className="balsim-dialog balsim-help-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Balancing help"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="balsim-dialog-title">
          <span>Balancing help</span>
          <button className="balsim-dialog-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="balsim-dialog-body balsim-help-body">
          <h3>1. Reading the measurements</h3>
          <p>
            Each bearing reading is a vector: amplitude at the running-speed
            (1×) frequency, and phase angle against the reference mark. In
            this simulator the angle is where the correction mass must be
            reasoned about, so always record amplitude <em>and</em> phase,
            at the same speed, for every run. A reading that does not repeat
            (amplitude wandering more than about 10–15%, phase more than
            about 10°) means something else is wrong — do not balance on
            unstable readings.
          </p>
          <p>
            <strong>Static unbalance</strong> is one heavy spot; the two
            bearings read roughly <strong>in-phase</strong>.{" "}
            <strong>Couple unbalance</strong> is two heavy spots opposite
            each other at the rotor ends; the bearings read roughly{" "}
            <strong>180° out-of-phase</strong> and the rotor tries to rock.
            Real rotors usually have both. The colour of each reading is its
            ISO velocity zone: green A, yellow B, orange C, red D
            (boundaries 1.4 / 2.8 / 4.5 mm/s rms).
          </p>

          <h3>2. Single-plane balancing</h3>
          <p>
            Use this for a narrow, disc-like rotor where unbalance sits
            mainly in one plane and both bearings read in-phase. It corrects
            static unbalance only; it cannot correct a couple.
          </p>
          <ol>
            <li>
              Run at the balancing speed. Record the initial vector V₀
              (amplitude and phase) at the bearing nearest the correction
              plane. Check the other bearing too.
            </li>
            <li>
              Stop. Fit a known <strong>trial weight</strong> at a known
              angle in the correction plane. Size it so the reading changes
              clearly — at least about 20–30% in amplitude or 20–30° in
              phase — but does not more than double. Too small a change
              makes the calculation noise; too large risks the machine.
            </li>
            <li>
              Run at the <em>same</em> speed. Record V₁. The vector change
              V₁ − V₀ is the effect of the trial weight alone; dividing by
              the trial unbalance (mass × radius at its angle) gives the
              influence coefficient — how much vibration one unit of
              unbalance in this plane causes, and at what phase.
            </li>
            <li>
              Correction unbalance = −V₀ ÷ influence coefficient. In plain
              terms: scale the trial weight by |V₀| / |V₁ − V₀| and turn it
              by the angle that makes its effect oppose V₀. Remove the trial
              weight, fit the correction at the calculated mass and angle
              (same radius; if the radius changes, scale mass inversely).
            </li>
            <li>
              Run again and verify. If the far bearing is still high or the
              bearings read out-of-phase, the rotor has couple unbalance —
              move to two-plane balancing.
            </li>
          </ol>

          <h3>3. Two-plane rigid balancing</h3>
          <p>
            For a longer rotor running well below its first critical speed,
            correct in two planes, as far apart as practical (near the rotor
            ends). A weight in either plane affects <em>both</em> bearings,
            so the two planes are solved together with the influence
            coefficient method — four runs, all at the same speed:
          </p>
          <ol>
            <li>Initial run: record both bearing vectors.</li>
            <li>
              Trial weight in plane 1 only; run; record both bearings. The
              two vector changes give plane 1&apos;s influence on each
              bearing.
            </li>
            <li>
              Remove it. Trial weight in plane 2 only; run; record both
              bearings. That completes the 2×2 influence matrix.
            </li>
            <li>
              Solve the two vector equations for the correction mass and
              angle in each plane that drives both bearings toward zero
              together. Remove trial weights, fit both corrections, run and
              verify. Repeat once if residual is still high — real machines
              are not perfectly linear and readings carry noise (this
              simulator adds measurement noise too).
            </li>
          </ol>
          <p>
            In this simulator: choose geometry, speed and mount stiffness in
            Set up, enter Balance, Start, note Left/Right vectors, Stop, add
            a trial weight with Add… (set its mass, angle, axial position
            and radius), Start again at the same speed, and work through the
            runs. The elapsed-time clock charges simulated job time for each
            start, stop and weight change, as in a real field job.
          </p>

          <h3>4. When is a rotor flexible?</h3>
          <p>
            Every rotor has natural frequencies Fn1, Fn2, … When running
            speed coincides with one, that is a <strong>critical speed</strong>:
            even small unbalance is amplified into large vibration, and the
            rotor deflects in that mode&apos;s shape. In this simulator Fn1
            and Fn2 are shown with the rotor mass under the diagram (toggle
            at lower left). They move dynamically: a larger rotor diameter
            or width raises mass and lowers Fn; a stiffer mount raises Fn;
            a longer bearing separation mainly lowers Fn2. Settings can
            place one mode, or both modes, below 40 Hz — for example rotor
            radius 1.0 m at mount slider 50 gives about Fn1 22.7 Hz and
            Fn2 32.7 Hz.
          </p>
          <p>
            Below about 0.80 × Fn1 the rotor behaves rigidly and this
            simulator uses its original rigid physics exactly. Beyond that
            the flexible model applies. Centre-hung: mode 1 drives both
            bearings in-phase, mode 2 out-of-phase. Overhung: the disc
            mode drives the bearings out-of-phase with the near bearing
            larger (lever rule), maximum deflection at the disc end.
          </p>
          <p>
            <strong>Overhung balancing:</strong> even pure static
            unbalance reads out-of-phase at the bearings — do not mistake
            it for a couple. Correct mainly in the disc plane; use a
            couple across the rotor width only for tilt. Through Fn1
            both bearings peak together and phase flips about 180°. A
            thin disc has no second synchronous critical: gyroscopic
            stiffening lifts the tilt branch faster than speed rises.
            A wide rotor can show a tilt critical (shown in the footer
            when it exists); balance it with a couple set just below it,
            after Fn1 is corrected.
          </p>
          <p>
            <strong>Phase through a critical:</strong> well below it, the
            deflection (high spot) sits close to the heavy spot. Approaching
            the critical, amplitude climbs and phase lag grows; at the
            critical the lag is about 90° and amplitude peaks; above it the
            lag approaches 180°, the high spot sits opposite the heavy spot,
            and the rotor self-centres — it spins about its mass centre.
            That is why a correction calculated below a critical points the
            wrong way above it, and why flexible rotors cannot be balanced
            at one speed only.
          </p>
          <p>
            <strong>Damping ζ</strong> (Flexible rotor panel, Low–High)
            controls the resonance: peak amplification is about 1/(2ζ) and
            the phase transition width is about 2ζ of Fn. Low ζ: tall,
            sharp peak, phase flips within a few percent of speed, readings
            near the critical are large and speed-sensitive. High ζ: low,
            broad peak, gentle phase change. The slider sets ζ1 for mode 1;
            ζ2 for mode 2 is 1.5 × ζ1 (both values are shown with the mass
            and Fn line). Default ζ1 is 8% — a well-damped training
            machine; lightly damped real machines can be 1–3%.
          </p>
          <p>
            <strong>Flexing animation:</strong> the sketch bends into
            the mode shape of the resonance zone you are in — arch near
            Fn1, S-shape near Fn2, disc-end deflection overhung. The
            display fades in from 0.80 × Fn and back to zero at the
            upper edge of the zone, 1.20 × Fn (later only if ζ is
            above 20%, when the damping-defined half-power edge passes
            1.20 × Fn), so one mode&apos;s tail does not mask the next
            mode&apos;s shape. The shape is shown with a minimum
            visibility in its zone even when the unbalance type excites
            that mode weakly — a static unbalance at midspan sits at
            mode 2&apos;s node and barely excites it physically. The
            vibration readings always use the true modal excitation,
            and the bending fades as you correct the residual
            unbalance away.
          </p>

          <h3>5. Modal (flexible) balancing, step by step</h3>
          <p>
            A flexible rotor&apos;s unbalance excites each mode separately,
            in proportion to how the unbalance distribution matches the mode
            shape. Modal balancing corrects one mode at a time, at a speed
            just below its critical where that mode dominates the readings —
            not exactly at the critical, where amplitude is maximum and
            phase races with small speed changes. This is the procedure of
            ISO 21940-12. In this simulator:
          </p>
          <ol>
            <li>
              <strong>Set up a flexible case.</strong> Centre-hung mounting;
              choose rotor size, mount stiffness and ζ so Fn1 (and ideally
              Fn2) sit in a range you can run through, and note Fn1/Fn2
              under the diagram.
            </li>
            <li>
              <strong>Balance rigidly first.</strong> Set a speed below
              0.80 × Fn1 and do the two-plane rigid balance of section 3.
              This removes static and couple unbalance so the modal steps
              start clean.
            </li>
            <li>
              <strong>Mode 1.</strong> Set speed to about
              0.85–0.95 × Fn1 with the Speed spinner in the Balance tab.
              The spinner is a live setpoint: change it while running
              and the rotor ramps to the new speed in real time, up or
              down, through any critical in between — no stop needed,
              and the job and weights are kept. Record both bearings
              once it settles (green ✓). Mode 1 dominates: readings are largely in-phase and
              large. Add a trial set shaped for mode 1 — mass near midspan,
              or in-phase masses in two planes — run at the same speed, and
              calculate the correction exactly as in single-plane work: the
              whole set is scaled by initial vibration ÷ change the trial
              set made, and turned by one angle. Fit the correction set and
              verify at the same speed; then check that passing through Fn1
              no longer produces a large peak.
            </li>
            <li>
              <strong>Mode 2.</strong> Set speed to about 0.85–0.95 × Fn2.
              Now mode 2 dominates: bearings read largely out-of-phase. Use
              a trial set shaped for mode 2 — masses either side of midspan
              at opposite angles (couple-like), which acts on mode 2 while
              leaving mode 1 and the rigid balance almost undisturbed.
              Calculate, fit, and verify the same way.
            </li>
            <li>
              <strong>Service speed.</strong> Run at the intended operating
              speed and through the criticals. If residual vibration is
              still high, make a final trim correction near service speed.
              Success means low vibration across the whole speed range,
              including passage through each critical — not just at one
              speed.
            </li>
          </ol>
          <p>
            Practical notes: keep speed steady during each pair of runs,
            because near a critical a small speed change moves phase a lot,
            especially at low ζ. If Fn1 and Fn2 are close together, the
            modes overlap and cannot be separated cleanly this way; real
            practice then uses multi-speed influence-coefficient balancing
            with more correction planes (for N modes, N+2 planes when
            low-speed balancing is kept). This simulator teaches the modal
            principle and procedure with two bearing sensors; it is not the
            full multi-plane industrial method.
          </p>

          <h3>6. Model limits and real-machine safety</h3>
          <p>
            The flexible model here is a two-mode lumped model with identical
            supports, one damping value per mode, and no gyroscopic,
            anisotropy, seal or oil-film effects. Fn values are training
            values from the simulator&apos;s calibration, not predictions
            for a specific machine. On a real machine: never dwell at a
            critical speed, secure trial weights against detachment, guard
            the rotor, stand out of the plane of rotation, and do not
            balance a rotor with cracks, looseness, rubs or misalignment —
            repair the fault first; balancing will not fix it.
          </p>
        </div>
      </div>
    </div>
  );
}
