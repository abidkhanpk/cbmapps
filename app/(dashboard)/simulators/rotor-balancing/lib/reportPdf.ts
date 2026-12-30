// Minimal text PDF generator for the balancing report download.
// No library dependency: builds a valid multi-page PDF with Helvetica
// text lines, as agreed (D1). Non-ASCII characters are transliterated
// for the PDF text; the on-screen report keeps the proper symbols.

export interface BalancingReportData {
  generatedAt: string;
  mounting: string;
  speedRpm: number;
  geometry: string;
  systemProperties: string;
  initialVibration: string;
  initialIso: string;
  finalVibration: string;
  finalIso: string;
  weights: string[];
  elapsedTime: string;
  log: string;
}

export function reportLines(data: BalancingReportData): string[] {
  const lines: string[] = [
    "Rotor Balancing Report",
    "======================",
    "",
    "Generated: " + data.generatedAt,
    "Mounting: " + data.mounting,
    "Operating speed: " + Math.round(data.speedRpm) + " rpm",
    "Rotor geometry: " + data.geometry,
    "System properties: " + data.systemProperties,
    "",
    "Initial vibration: " + data.initialVibration,
    "Initial ISO zones: " + data.initialIso,
    "Final vibration: " + data.finalVibration,
    "Final ISO zones: " + data.finalIso,
    "",
    "Correction weights fitted:",
  ];
  if (data.weights.length === 0) {
    lines.push("  (none)");
  } else {
    data.weights.forEach((w, i) => lines.push("  " + (i + 1) + ". " + w));
  }
  lines.push("");
  lines.push("Elapsed job time: " + data.elapsedTime);
  lines.push("");
  lines.push("Job log:");
  lines.push("--------");
  for (const line of data.log.split("\n")) {
    if (line.trim() !== "") lines.push(line);
  }
  return lines;
}

function pdfText(line: string): string {
  return line
    .replace(/ζ/g, "zeta")
    .replace(/°/g, " deg")
    .replace(/μ/g, "u")
    .replace(/·/g, "-")
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapLine(line: string, width = 92): string[] {
  if (line.length <= width) return [line];
  const out: string[] = [];
  let rest = line;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(" ", width);
    if (cut <= 0) cut = width;
    out.push(rest.slice(0, cut));
    rest = "  " + rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}

export function buildReportPdf(data: BalancingReportData): Blob {
  const wrapped: string[] = [];
  for (const line of reportLines(data)) wrapped.push(...wrapLine(line));
  const linesPerPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([]);

  // Object layout: 1 catalog, 2 pages, 3 font, then per page:
  // page object + content object.
  const objects: string[] = [];
  const pageObjectIds = pages.map((_, i) => 4 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] =
    "<< /Type /Pages /Kids [" +
    pageObjectIds.map((id) => id + " 0 R").join(" ") +
    "] /Count " +
    pages.length +
    " >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pages.forEach((pageLines, i) => {
    const pageId = pageObjectIds[i];
    const contentId = pageId + 1;
    objects[pageId] =
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
      "/Resources << /Font << /F1 3 0 R >> >> /Contents " +
      contentId +
      " 0 R >>";
    const streamLines = ["BT /F1 11 Tf 48 794 Td 15 TL"];
    pageLines.forEach((line, j) => {
      if (j > 0) streamLines.push("T*");
      streamLines.push("(" + pdfText(line) + ") Tj");
    });
    streamLines.push("ET");
    const stream = streamLines.join("\n");
    objects[contentId] =
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream";
  });

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = pdf.length;
    pdf += id + " 0 obj\n" + objects[id] + "\nendobj\n";
  }
  const xrefStart = pdf.length;
  pdf += "xref\n0 " + objects.length + "\n";
  pdf += "0000000000 65535 f \n";
  for (let id = 1; id < objects.length; id++) {
    pdf += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
  }
  pdf +=
    "trailer\n<< /Size " +
    objects.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xrefStart +
    "\n%%EOF\n";
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadReportPdf(data: BalancingReportData): void {
  const blob = buildReportPdf(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rotor-balancing-report.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
