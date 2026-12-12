/**
 * Lightweight demand forecasting using Simple Exponential Smoothing (SES)
 * and reorder-point planning. Pure functions: no I/O, deterministic output.
 */
export type DemandPoint = { date: string; quantity: number };
export type FittedPoint = {
  date: string;
  actual: number;
  predicted: number | null;
};
export type StockStatus =
  "out_of_stock" | "low_stock" | "healthy" | "overstock";

export type Forecast = {
  ready: boolean; // at least MIN_HISTORY complete days observed
  observations: number;
  dailyDemand: number; // SES level = constant forecast for each future day
  fitted: FittedPoint[];
  safetyStock: number;
  reorderPoint: number;
  target: number;
  recommended: number;
  daysOfCover: number | null;
  status: StockStatus;
  mae: number | null;
  rmse: number | null;
  mape: number | null;
};

export const MIN_HISTORY = 7;
export const MAX_HISTORY = 90;
const DAY = 86400000;

const round = (value: number, digits = 4) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** Converts a timestamp or date to its UTC calendar day (YYYY-MM-DD). */
export const utcDay = (value: string | Date) =>
  new Date(value).toISOString().slice(0, 10);

/**
 * Builds a complete daily demand series: from the day after registration to
 * the day before `now` (both potentially incomplete days excluded), zero-filled,
 * limited to the most recent MAX_HISTORY days.
 */
export function dailyHistory(
  createdAt: string | Date,
  demand: DemandPoint[],
  now: Date = new Date(),
): DemandPoint[] {
  const totals = new Map<string, number>();
  for (const d of demand)
    totals.set(d.date, (totals.get(d.date) ?? 0) + d.quantity);
  const first = Date.parse(utcDay(createdAt)) + DAY;
  const last = Date.parse(utcDay(now)) - DAY;
  const start = Math.max(first, last - (MAX_HISTORY - 1) * DAY);
  const series: DemandPoint[] = [];
  for (let t = start; t <= last; t += DAY) {
    const date = new Date(t).toISOString().slice(0, 10);
    series.push({ date, quantity: totals.get(date) ?? 0 });
  }
  return series;
}

/**
 * @param history   complete daily demand observations, oldest first
 * @param quantity  current stock on hand
 * @param leadDays  replenishment lead time in days
 * @param minStock  minimum stock (fallback reorder threshold)
 * @param alpha     smoothing constant, 0 < alpha <= 1
 * @param reviewDays review period used for the replenishment target
 * @param z         safety factor (1.65 ≈ 95% cycle service level)
 */
export function forecast(
  history: DemandPoint[],
  quantity: number,
  leadDays: number,
  minStock: number,
  alpha = 0.3,
  reviewDays = 14,
  z = 1.65,
): Forecast {
  if (!(alpha > 0 && alpha <= 1)) throw new Error("alpha must be in (0, 1]");
  if (history.some((p) => !Number.isFinite(p.quantity) || p.quantity < 0))
    throw new Error("Demand must be a non-negative number");

  // SES: level_t = alpha * y_t + (1 - alpha) * level_{t-1}; level_1 = y_1.
  // Each prediction is the level *before* the observation (no leakage).
  let level: number | null = null;
  const fitted: FittedPoint[] = [];
  const errors: { actual: number; predicted: number }[] = [];
  for (const point of history) {
    const predicted = level;
    fitted.push({
      date: point.date,
      actual: point.quantity,
      predicted: predicted === null ? null : round(predicted),
    });
    if (predicted !== null) errors.push({ actual: point.quantity, predicted });
    level =
      level === null
        ? point.quantity
        : alpha * point.quantity + (1 - alpha) * level;
  }
  const dailyDemand = level === null ? 0 : round(level);
  const ready = history.length >= MIN_HISTORY;

  const mae = errors.length
    ? round(
        errors.reduce((s, e) => s + Math.abs(e.actual - e.predicted), 0) /
          errors.length,
      )
    : null;
  const rmse = errors.length
    ? Math.sqrt(
        errors.reduce((s, e) => s + (e.actual - e.predicted) ** 2, 0) /
          errors.length,
      )
    : null;
  const nonZero = errors.filter((e) => e.actual > 0);
  const mape = nonZero.length
    ? round(
        (nonZero.reduce(
          (s, e) => s + Math.abs(e.actual - e.predicted) / e.actual,
          0,
        ) /
          nonZero.length) *
          100,
      )
    : null;

  let safetyStock = 0;
  let reorderPoint = minStock;
  let target = minStock;
  if (ready) {
    const n = history.length;
    const mean = history.reduce((s, p) => s + p.quantity, 0) / n;
    const sd = Math.sqrt(
      history.reduce((s, p) => s + (p.quantity - mean) ** 2, 0) / (n - 1),
    );
    safetyStock = Math.ceil(round(z * sd * Math.sqrt(leadDays)));
    reorderPoint = Math.max(
      minStock,
      Math.ceil(round(dailyDemand * leadDays + safetyStock)),
    );
    target = Math.max(
      reorderPoint,
      Math.ceil(round(dailyDemand * (leadDays + reviewDays) + safetyStock)),
    );
  }
  const recommended = Math.max(0, target - quantity);
  const daysOfCover = dailyDemand > 0 ? round(quantity / dailyDemand, 1) : null;

  let status: StockStatus = "healthy";
  if (quantity <= 0) status = "out_of_stock";
  else if (quantity <= reorderPoint) status = "low_stock";
  else if (ready && target > 0 && quantity > target * 1.5) status = "overstock";

  return {
    ready,
    observations: history.length,
    dailyDemand,
    fitted,
    safetyStock,
    reorderPoint,
    target,
    recommended,
    daysOfCover,
    status,
    mae,
    rmse: rmse === null ? null : round(rmse),
    mape,
  };
}
