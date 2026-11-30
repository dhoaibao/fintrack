/**
 * The shape of the total assets chart of the hero (S-Overview-Desktop and F06).
 * These are screen coordinates only: no amount is ever made from them.
 */
export const CHART_WIDTH = 400;
export const CHART_HEIGHT = 150;
// Where the lowest and the highest point of the artboard stand.
const LOW = 129.6;
const HIGH = 14.2;
/** The months of "6T"; "1N" shows the whole series, which holds up to 12. */
export const HALF_YEAR = 6;
const LABEL_STEP = 3;

export interface ChartPoint {
  x: number;
  y: number;
}

export function chartPoints(totals: readonly bigint[]): ChartPoint[] {
  let min = totals[0] ?? 0n;
  let max = min;
  for (const total of totals) {
    if (total < min) min = total;
    if (total > max) max = total;
  }
  return totals.map((total, index) => {
    const ratio =
      max === min
        ? 0.5
        : Number(((total - min) * 10_000n) / (max - min)) / 10_000;
    return {
      x:
        totals.length === 1
          ? CHART_WIDTH / 2
          : (index * CHART_WIDTH) / (totals.length - 1),
      y: LOW - ratio * (LOW - HIGH),
    };
  });
}

const at = (value: number) => value.toFixed(1);

/** A smooth line through the points; one point makes a flat line. */
export function linePath(points: readonly ChartPoint[]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  if (rest.length === 0) {
    return `M0,${at(first.y)}L${at(CHART_WIDTH)},${at(first.y)}`;
  }
  let previous = first;
  let path = `M${at(first.x)},${at(first.y)}`;
  for (const point of rest) {
    const middle = at((previous.x + point.x) / 2);
    path += `C${middle},${at(previous.y)} ${middle},${at(point.y)} ${at(point.x)},${at(point.y)}`;
    previous = point;
  }
  return path;
}

export function areaPath(points: readonly ChartPoint[]): string {
  const line = linePath(points);
  return line && `${line}L${CHART_WIDTH},${CHART_HEIGHT}L0,${CHART_HEIGHT}Z`;
}

/** Every third month from the first, and the last, which reads "Nay". */
export function labelledIndexes(count: number): number[] {
  const last = count - 1;
  const stepped: number[] = [];
  // A label right before the last one would run into "Nay".
  for (let index = 0; index < last - 1; index += LABEL_STEP) {
    stepped.push(index);
  }
  return count > 0 ? [...stepped, last] : [];
}

/** `YYYY-MM` as "Th12". */
export function axisMonth(month: string): string {
  return `Th${Number(month.slice(5))}`;
}

/** `YYYY-MM` as "Tháng 8/2026". */
export function tooltipMonth(month: string): string {
  return `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;
}

/** What the picture says, for whoever cannot see it. */
export function chartSummary(totals: readonly bigint[]): string {
  const first = totals[0];
  const last = totals.at(-1);
  if (first === undefined || last === undefined || totals.length === 1) {
    return 'Tổng tài sản của tháng này';
  }
  const span = `trong ${totals.length} tháng`;
  if (last === first) return `Tổng tài sản không đổi ${span}`;
  const word = last > first ? 'tăng' : 'giảm';
  if (first <= 0n) return `Tổng tài sản ${word} ${span}`;
  const change = last > first ? last - first : first - last;
  return `Tổng tài sản ${word} ${(change * 100n) / first}% ${span}`;
}
