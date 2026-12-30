// Port of the java.text.DecimalFormat patterns used by the original applet:
// "0.0#" (Complex.toString), "0" (Complex/ExcentricMass), "0.#"
// (ExcentricMass.toString), "#,##0" (geometry text fields), "#.0" (rotor mass
// label) and "00" (clock). Java DecimalFormat rounds HALF_EVEN by default.
function roundHalfEven(value: number, fracDigits: number): number {
  const factor = 10 ** fracDigits;
  const scaled = Math.abs(value) * factor;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let rounded: number;
  if (diff > 0.5) rounded = floor + 1;
  else if (diff < 0.5) rounded = floor;
  else rounded = floor % 2 === 0 ? floor : floor + 1;
  return (value < 0 ? -rounded : rounded) / factor;
}

export function formatDecimal(
  value: number,
  minFrac: number,
  maxFrac: number,
  grouping = false,
  minInt = 1,
): string {
  const rounded = roundHalfEven(value, maxFrac);
  let text = Math.abs(rounded).toFixed(maxFrac);
  if (maxFrac > minFrac) {
    text = text.replace(/0+$/, "").replace(/\.$/, "");
    const fracLen = text.includes(".") ? text.split(".")[1].length : 0;
    if (fracLen < minFrac) {
      text += (text.includes(".") ? "" : ".") + "0".repeat(minFrac - fracLen);
    }
  }
  const [intPart, fracPart] = text.split(".");
  let intText = intPart.padStart(minInt, "0");
  if (grouping) intText = intText.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = rounded < 0 ? "-" : "";
  return sign + intText + (fracPart ? "." + fracPart : "");
}

// DecimalFormat("0.0#")
export const twoDecimalFormat = (v: number) => formatDecimal(v, 1, 2);
// DecimalFormat("0")
export const noDecimalFormat = (v: number) => formatDecimal(v, 0, 0);
// DecimalFormat("0.#")
export const oneDecimalFormat = (v: number) => formatDecimal(v, 0, 1);
// DecimalFormat("#,##0")
export const groupedNoDecimalFormat = (v: number) => formatDecimal(v, 0, 0, true);
// DecimalFormat("#.0")
export const hashOneDecimalFormat = (v: number) => formatDecimal(v, 1, 1);
// DecimalFormat("00")
export const twoZerosFormat = (v: number) => formatDecimal(v, 0, 0, false, 2);
