export type BarTone = "accent" | "warn" | "series-1" | "series-2";

export type BarRow = {
  key: string;
  label: string;
  value: number;
  display: string;
  tone?: BarTone;
};
