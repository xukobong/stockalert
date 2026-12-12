/**
 * Reproducible evaluation for the study (Chapters 4–5).
 * 1. Forecast accuracy: SES (several alphas) vs naive and 7-day moving average,
 *    one-step-ahead on each product's complete daily demand history.
 * 2. Algorithm cost: time to compute forecasts for n products.
 * 3. API response time: repeated authenticated requests to the running server.
 * 4. Replenishment simulation: fixed minimum-stock reorder policy vs the
 *    SES-driven reorder point policy, replaying each product's demand.
 * Writes docs/evaluation/results.json. Requires the database and server.
 */
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import { pool, transaction } from "../src/lib/db";
import { dailyHistory, forecast, type DemandPoint } from "../src/lib/forecast";
import { loadSettings, productForecasts } from "../src/lib/data";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
const r2 = (v: number) => Math.round(v * 100) / 100;

function errors(actual: number[], predicted: (number | null)[]) {
  const pairs = actual.map((a, i) => [a, predicted[i]] as const).filter(([, p]) => p !== null) as [number, number][];
  const mae = pairs.reduce((s, [a, p]) => s + Math.abs(a - p), 0) / pairs.length;
  const rmse = Math.sqrt(pairs.reduce((s, [a, p]) => s + (a - p) ** 2, 0) / pairs.length);
  const nz = pairs.filter(([a]) => a > 0);
  const mape = (nz.reduce((s, [a, p]) => s + Math.abs(a - p) / a, 0) / nz.length) * 100;
  return { mae, rmse, mape, n: pairs.length };
}
const naive = (y: number[]) => y.map((_, i) => (i === 0 ? null : y[i - 1]));
const movingAverage = (y: number[], k: number) =>
  y.map((_, i) => (i < k ? null : y.slice(i - k, i).reduce((a, b) => a + b, 0) / k));
const ses = (h: DemandPoint[], alpha: number) => forecast(h, 0, 7, 0, alpha).fitted.map((f) => f.predicted);

function stats(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, mean: r2(s.reduce((a, b) => a + b, 0) / s.length), median: r2(q(0.5)), p95: r2(q(0.95)), min: r2(s[0]), max: r2(s.at(-1)!) };
}

/** Periodic-review simulation with lead time; orders arrive after leadDays. */
function simulate(demand: number[], start: number, lead: number, policy: (day: number, position: number) => { reorderAt: number; orderUpTo: number }) {
  let onHand = start;
  const pipeline: { due: number; qty: number }[] = [];
  let stockoutDays = 0, lost = 0, totalDemand = 0, inventorySum = 0, orders = 0;
  demand.forEach((d, day) => {
    for (const o of pipeline.filter((o) => o.due === day)) onHand += o.qty;
    const served = Math.min(onHand, d);
    if (served < d) { stockoutDays++; lost += d - served; }
    onHand -= served; totalDemand += d; inventorySum += onHand;
    const position = onHand + pipeline.filter((o) => o.due > day).reduce((s, o) => s + o.qty, 0);
    const { reorderAt, orderUpTo } = policy(day, position);
    if (position <= reorderAt && orderUpTo > position) { pipeline.push({ due: day + lead, qty: orderUpTo - position }); orders++; }
  });
  return { stockoutDays, fillRate: totalDemand ? (totalDemand - lost) / totalDemand : 1, avgInventory: inventorySum / demand.length, orders };
}

async function main() {
  const now = new Date();
  const { settings, items } = await transaction(async (c) => {
    const settings = await loadSettings(c);
    return { settings, items: await productForecasts(c, settings, now) };
  }, "REPEATABLE READ");

  // 1. Accuracy comparison
  const methods: Record<string, (h: DemandPoint[]) => (number | null)[]> = {
    "Naive (previous day)": (h) => naive(h.map((p) => p.quantity)),
    "Moving average (7 days)": (h) => movingAverage(h.map((p) => p.quantity), 7),
    "SES α=0.1": (h) => ses(h, 0.1),
    "SES α=0.3 (deployed)": (h) => ses(h, 0.3),
    "SES α=0.5": (h) => ses(h, 0.5),
  };
  const WARMUP = 7; // score every method on the same days (after 7-day warm-up)
  const accuracy = Object.entries(methods).map(([name, fn]) => {
    const per = items.map(({ product, forecast: f }) => {
      const history = dailyHistory(product.created_at, [], now); // placeholder replaced below
      void history;
      const h = f.fitted.map((p) => ({ date: p.date, quantity: p.actual }));
      const pred = fn(h).map((p, i) => (i < WARMUP ? null : p));
      return errors(h.map((p) => p.quantity), pred);
    });
    const avg = (k: "mae" | "rmse" | "mape") => r2(per.reduce((s, e) => s + e[k], 0) / per.length);
    return { method: name, mae: avg("mae"), rmse: avg("rmse"), mape: avg("mape"), daysScored: per[0]?.n ?? 0 };
  });
  const perProduct = items.map(({ product: p, forecast: f }) => ({
    sku: p.sku, name: p.name, unit: p.unit, observations: f.observations, meanDemand: r2(f.fitted.reduce((s, x) => s + x.actual, 0) / f.fitted.length),
    dailyForecast: f.dailyDemand, safetyStock: f.safetyStock, reorderPoint: f.reorderPoint, minStock: p.reorder_level,
    target: f.target, onHand: p.quantity, recommended: f.recommended, daysOfCover: f.daysOfCover, status: f.status,
    mae: f.mae === null ? null : r2(f.mae), rmse: f.rmse === null ? null : r2(f.rmse), mape: f.mape === null ? null : r2(f.mape),
  }));

  // 2. Algorithm cost
  const sample = items[0].forecast.fitted.map((p) => ({ date: p.date, quantity: p.actual }));
  const algorithm = [];
  for (const n of [1, 100, 1000, 10000]) {
    const t = performance.now();
    for (let i = 0; i < n; i++) forecast(sample, 100, 7, 10, settings.alpha, settings.review_days, settings.service_z);
    const ms = performance.now() - t;
    algorithm.push({ products: n, totalMs: r2(ms), perProductMicroseconds: r2((ms * 1000) / n) });
  }

  // 3. API response times
  const login = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const time = async (n: number, run: () => Promise<Response>) => {
    const out: number[] = [];
    await run(); // warm-up
    for (let i = 0; i < n; i++) { const t = performance.now(); const r = await run(); await r.arrayBuffer(); if (!r.ok) throw new Error(`HTTP ${r.status}`); out.push(performance.now() - t); }
    return stats(out);
  };
  const get = (path: string) => () => fetch(base + path, { headers: { Cookie: cookie } });
  const fixture = items.find((i) => i.product.quantity > 50)!.product;
  const responseTimes: Record<string, unknown> = {
    "Sign in (POST /api/auth/login)": await time(20, () => fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) })),
    "Workspace snapshot with all forecasts (GET /api/workspace)": await time(50, get("/api/workspace")),
    "Single product forecast series (GET /api/forecasts/:id)": await time(50, get("/api/forecasts/" + fixture.id)),
    "Record stock movement (POST /api/movements)": await time(30, () => fetch(base + "/api/movements", { method: "POST", headers: { "Content-Type": "application/json", Origin: base, Cookie: cookie }, body: JSON.stringify({ product_id: fixture.id, type: "IN", quantity: 1, reason: "Evaluation timing", reference: "EVAL", request_id: randomUUID() }) })),
    "Inventory CSV report (GET /api/reports?kind=inventory)": await time(30, get("/api/reports?kind=inventory")),
    "Movement history CSV (GET /api/reports?kind=movements)": await time(30, get("/api/reports?kind=movements")),
    "Dashboard page render (GET /)": await time(30, get("/")),
    "Forecast page render (GET /forecasts)": await time(30, get("/forecasts")),
  };
  // Undo timing receipts with one compensating movement, then remove both from history.
  await transaction(async (c) => {
    const n = (await c.query("SELECT coalesce(sum(quantity),0)::int AS n FROM movements WHERE reason='Evaluation timing' AND product_id=$1", [fixture.id])).rows[0].n;
    await c.query("DELETE FROM movements WHERE reason='Evaluation timing' AND product_id=$1", [fixture.id]);
    await c.query("UPDATE products SET quantity = quantity - $2 WHERE id=$1", [fixture.id, n]);
  });
  await fetch(base + "/api/auth/logout", { method: "POST", headers: { Origin: base, Cookie: cookie } });

  // 4. Replenishment simulation (second half of each history, policies set from first half)
  const simulation = items.map(({ product: p, forecast: f }) => {
    const y = f.fitted.map((x) => x.actual);
    const half = Math.floor(y.length / 2);
    const train = f.fitted.slice(0, half).map((x) => ({ date: x.date, quantity: x.actual }));
    const test = y.slice(half);
    const start = Math.round((train.reduce((s, x) => s + x.quantity, 0) / train.length) * (p.lead_days + settings.review_days));
    // Baseline: reorder when position falls to the fixed minimum stock; order up to 2× minimum.
    const fixed = simulate(test, start, p.lead_days, () => ({ reorderAt: p.reorder_level, orderUpTo: p.reorder_level * 2 }));
    // SES policy: re-forecast daily from all data seen so far (no look-ahead).
    const sesPolicy = simulate(test, start, p.lead_days, (day) => {
      const seen = [...train, ...test.slice(0, day + 1).map((q, i) => ({ date: String(i), quantity: q }))];
      const g = forecast(seen, 0, p.lead_days, p.reorder_level, settings.alpha, settings.review_days, settings.service_z);
      return { reorderAt: g.reorderPoint, orderUpTo: g.target };
    });
    return { sku: p.sku, days: test.length, fixed, ses: sesPolicy };
  });
  const agg = (k: "fixed" | "ses") => ({
    stockoutDays: simulation.reduce((s, x) => s + x[k].stockoutDays, 0),
    meanFillRate: r2((simulation.reduce((s, x) => s + x[k].fillRate, 0) / simulation.length) * 100),
    meanAvgInventory: r2(simulation.reduce((s, x) => s + x[k].avgInventory, 0) / simulation.length),
    orders: simulation.reduce((s, x) => s + x[k].orders, 0),
  });

  const results = {
    generatedAt: now.toISOString(),
    environment: { node: process.version, platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, memoryGb: r2(os.totalmem() / 2 ** 30) },
    settings,
    dataset: { products: items.length, note: "Seeded sample data: 60 days of synthetic daily stock-outs per product (labelled 'Sample sale')." },
    accuracy, perProduct, algorithm, responseTimes,
    simulation: { perProduct: simulation.map((s) => ({ ...s, fixed: { ...s.fixed, fillRate: r2(s.fixed.fillRate * 100), avgInventory: r2(s.fixed.avgInventory) }, ses: { ...s.ses, fillRate: r2(s.ses.fillRate * 100), avgInventory: r2(s.ses.avgInventory) } })), fixed: agg("fixed"), ses: agg("ses") },
  };
  await writeFile("docs/evaluation/results.json", JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ accuracy, algorithm, simulation: results.simulation.fixed, ses: results.simulation.ses }, null, 1));
}
try { await main(); } finally { await pool.end(); }
