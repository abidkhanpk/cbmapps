"use client";

// JSpinner-style number editor, tracing Swing JSpinner + SpinnerNumberModel
// as used by BalSim.SpeedSpinner (BalSim.customInit: SpinnerNumberModel
// (1800.0, 600.0, 7200.0, 1.0)) and MassAddDialog.customInit spinner models:
// typing edits text only; the value is committed (and range-checked) on
// Enter or focus loss, as in JSpinner.NumberEditor commitEdit(). Invalid
// or out-of-range text reverts to the prior committed value instead of
// being clamped. The spinner next/previous buttons and ArrowUp/ArrowDown
// step the committed value immediately (SpinnerNumberModel
// getNextValue()/getPreviousValue(): no step past the min/max, no clamping).
import { useState } from "react";

interface Props {
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (value: number) => void;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function SpinnerInput({
  value,
  min,
  max,
  step,
  onCommit,
  className,
  style,
  title,
  autoFocus,
  ariaLabel,
  disabled,
}: Props) {
  // null = not editing, display the committed value
  const [text, setText] = useState<string | null>(null);

  const parse = (raw: string): number | null => {
    if (raw.trim() === "") return null;
    const v = Number(raw);
    return Number.isFinite(v) ? v : null;
  };

  const commitText = () => {
    if (text === null) return;
    const v = parse(text);
    setText(null);
    if (v !== null) {
      // Typed values are clamped into range, never silently reverted.
      const clamped = Math.min(max, Math.max(min, v));
      if (clamped !== value) onCommit(clamped);
    }
    // Non-numeric text reverts to prior value (text cleared).
  };

  const stepBy = (direction: 1 | -1) => {
    // Base the step on valid typed text if present, else committed value.
    const typed = text === null ? null : parse(text);
    const base =
      typed !== null && typed >= min && typed <= max ? typed : value;
    // Round away binary noise from fractional steps (e.g. 0.1 oz).
    const candidate = Number((base + direction * step).toPrecision(12));
    setText(null);
    if (candidate >= min && candidate <= max) {
      onCommit(candidate);
    }
    // Past the model bounds SpinnerNumberModel returns no next value:
    // the value stays as it was.
  };

  return (
    <span className="balsim-spinner-wrap" style={style}>
      <input
        type="text"
        inputMode="decimal"
        className={className}
        title={title}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        disabled={disabled}
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commitText}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitText();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            stepBy(1);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            stepBy(-1);
          }
        }}
      />
      <span className="balsim-spinner-buttons">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Next value"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(1)}
        >
          ▲
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Previous value"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(-1)}
        >
          ▼
        </button>
      </span>
    </span>
  );
}
