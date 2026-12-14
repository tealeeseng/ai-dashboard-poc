export function fitDomain(
  values: readonly number[],
  min: number,
  max: number,
  step: number,
  minSpan = step,
): { lo: number; hi: number } {
  if (values.length === 0) return { lo: min, hi: max };

  let lo = Math.floor(Math.min(...values) / step) * step;
  let hi = Math.ceil(Math.max(...values) / step) * step;

  if (hi - lo < minSpan) {
    const middle = (lo + hi) / 2;
    lo = middle - minSpan / 2;
    hi = middle + minSpan / 2;
  }

  return {
    lo: Math.max(min, Math.floor(lo / step) * step),
    hi: Math.min(max, Math.ceil(hi / step) * step),
  };
}

export function ticksFor(lo: number, hi: number, count = 5): number[] {
  if (hi <= lo) return [lo];
  const step = (hi - lo) / (count - 1);
  return Array.from({ length: count }, (_, index) => lo + step * index);
}

export function formatTick(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
