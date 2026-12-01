import Decimal from "break_infinity.js";

export { Decimal };
export type Num = Decimal;
export const D = (value: Decimal | number | string) => new Decimal(value);
export const ZERO = new Decimal(0);

// Long names for the balance display, short suffixes for dense lists.
const LONG = [
  "Million",
  "Billion",
  "Trillion",
  "Quadrillion",
  "Quintillion",
  "Sextillion",
  "Septillion",
  "Octillion",
  "Nonillion",
  "Decillion",
  "Undecillion",
  "Duodecillion",
  "Tredecillion",
  "Quattuordecillion",
  "Quindecillion",
];
const SHORT = [
  "M",
  "B",
  "T",
  "Qa",
  "Qi",
  "Sx",
  "Sp",
  "Oc",
  "No",
  "Dc",
  "UDc",
  "DDc",
  "TDc",
  "QaDc",
  "QiDc",
];

function toDecimal(value: Decimal | number) {
  return value instanceof Decimal ? value : new Decimal(value);
}

function trim(value: number, digits: number) {
  return value
    .toFixed(digits)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}

/** 1,250 · 1.25 Million · 1.25 Quadrillion · 1.25e51 */
export function formatNumber(
  input: Decimal | number,
  { short = false, decimals = 0 }: { short?: boolean; decimals?: number } = {},
): string {
  const value = toDecimal(input);
  if (!Number.isFinite(value.mantissa) || value.lt(0))
    return value.lt(0) ? "-" + formatNumber(value.neg(), { short }) : "0";
  if (value.lt(1e6)) {
    const n = value.toNumber();
    const digits = n < 100 ? decimals : 0;
    return n.toLocaleString("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    });
  }
  const exponent = value.exponent;
  const group = Math.floor(exponent / 3) - 2;
  if (group < LONG.length) {
    const scaled = value.mantissa * 10 ** (exponent - (group + 2) * 3);
    return `${trim(scaled, scaled >= 100 ? 1 : 2)}${short ? SHORT[group] : " " + LONG[group]}`;
  }
  return `${trim(value.mantissa, 2)}e${exponent}`;
}

export const formatShort = (value: Decimal | number, decimals = 0) =>
  formatNumber(value, { short: true, decimals });

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400),
    h = Math.floor(s / 3600) % 24,
    m = Math.floor(s / 60) % 60,
    sec = s % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/** Serialize a Decimal to a portable string (works past 1e308). */
export const ser = (value: Decimal) => value.toString();
export function deser(value: unknown, fallback = ZERO): Decimal {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  try {
    const d = new Decimal(value);
    return Number.isFinite(d.mantissa) &&
      Number.isFinite(d.exponent) &&
      d.gte(0)
      ? d
      : fallback;
  } catch {
    return fallback;
  }
}
