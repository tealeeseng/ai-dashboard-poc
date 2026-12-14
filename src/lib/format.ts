import type { Measure } from "./dashboard";
import type { WorksheetMeasure } from "./worksheet";

const integerFormat = new Intl.NumberFormat("en");
const decimalFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatNumber(value: number): string {
  return integerFormat.format(value);
}

export function formatAverage(value: number | null): string {
  return value === null ? "—" : decimalFormat.format(value);
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${decimalFormat.format(value)}%`;
}

export function formatMeasureValue(
  measure: Measure,
  value: number | null,
): string {
  if (value === null) return "—";
  if (measure === "students") return formatNumber(value);
  if (measure === "passRate") return formatPercent(value);
  return decimalFormat.format(value);
}

export function formatWorksheetMeasureValue(
  measure: WorksheetMeasure,
  value: number | null,
): string {
  if (value === null) return "—";
  if (measure === "students" || measure === "totalAbsences") {
    return formatNumber(Math.round(value));
  }
  if (measure === "passRate") return formatPercent(value);
  return decimalFormat.format(value);
}
