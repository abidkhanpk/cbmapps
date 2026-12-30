"use client";

// In-app balancing report dialog, replacing the original external
// report page. Shows the job summary and downloads it as a PDF.
import { useEffect, useRef } from "react";
import { dialogKeyDown } from "./dialogKeyboard";
import {
  downloadReportPdf,
  type BalancingReportData,
} from "../lib/reportPdf";

export default function ReportDialog({
  data,
  onClose,
}: {
  data: BalancingReportData;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  const row = (label: string, value: string) => (
    <tr>
      <td className="balsim-report-label">{label}</td>
      <td>{value}</td>
    </tr>
  );

  return (
    <div
      className="balsim-dialog-overlay"
      onKeyDown={(e) => dialogKeyDown(e, dialogRef, onClose)}
    >
      <div
        className="balsim-dialog balsim-help-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Balancing report"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="balsim-dialog-title">
          <span>Rotor Balancing Report</span>
          <button className="balsim-dialog-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="balsim-dialog-body balsim-help-body">
          <table className="balsim-report-table">
            <tbody>
              {row("Generated", data.generatedAt)}
              {row("Mounting", data.mounting)}
              {row("Operating speed", Math.round(data.speedRpm) + " rpm")}
              {row("Rotor geometry", data.geometry)}
              {row("System properties", data.systemProperties)}
              {row("Initial vibration", data.initialVibration)}
              {row("Initial ISO zones", data.initialIso)}
              {row("Final vibration", data.finalVibration)}
              {row("Final ISO zones", data.finalIso)}
              {row("Elapsed job time", data.elapsedTime)}
            </tbody>
          </table>
          <h3>Correction weights fitted</h3>
          {data.weights.length === 0 ? (
            <p>(none)</p>
          ) : (
            <ol>
              {data.weights.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ol>
          )}
          <h3>Job log</h3>
          <pre className="balsim-report-log">{data.log.trim()}</pre>
          <div className="balsim-dialog-buttons">
            <button
              className="balsim-button"
              style={{ width: 140 }}
              onClick={() => downloadReportPdf(data)}
            >
              Download PDF
            </button>
            <button className="balsim-button" style={{ width: 90 }} onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
