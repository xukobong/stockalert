import type { PoolClient } from "pg";
import { transaction } from "./db";
import { dailyHistory, forecast, utcDay, type Forecast } from "./forecast";
import type { User } from "./auth";
import type {
  Alert,
  Movement,
  Product,
  ProductView,
  Settings,
  Workspace,
} from "./types";

const HISTORY_SQL = `
  SELECT product_id, to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
         sum(quantity)::int AS quantity
  FROM movements
  WHERE type = 'OUT' AND occurred_at >= (now() AT TIME ZONE 'UTC')::date - 92
  GROUP BY 1, 2`;

export async function loadSettings(c: PoolClient): Promise<Settings> {
  return (
    await c.query<Settings>(
      "SELECT organization, alpha, review_days, service_z FROM settings WHERE id=1",
    )
  ).rows[0];
}

/** Forecasts for each active product, computed from one consistent snapshot. */
export async function productForecasts(
  c: PoolClient,
  settings: Settings,
  now = new Date(),
  productIds?: string[],
) {
  const products = (
    await c.query<Product>(
      `SELECT id, name, sku, category, unit, unit_cost, quantity, reorder_level,
              lead_days, archived, created_at
       FROM products WHERE NOT archived ${productIds ? "AND id = ANY($1::uuid[])" : ""}
       ORDER BY name`,
      productIds ? [productIds] : [],
    )
  ).rows;
  const demand = new Map<string, { date: string; quantity: number }[]>();
  for (const row of (await c.query(HISTORY_SQL)).rows) {
    const list = demand.get(row.product_id) ?? [];
    list.push({ date: row.date, quantity: row.quantity });
    demand.set(row.product_id, list);
  }
  return products.map((p) => {
    const history = dailyHistory(p.created_at, demand.get(p.id) ?? [], now);
    const f = forecast(
      history,
      p.quantity,
      p.lead_days,
      p.reorder_level,
      settings.alpha,
      settings.review_days,
      settings.service_z,
    );
    return { product: p, forecast: f };
  });
}

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

export async function workspace(user: User): Promise<Workspace> {
  const started = performance.now();
  return transaction(async (c) => {
    const now = new Date();
    const settings = await loadSettings(c);
    const results = await productForecasts(c, settings, now);
    const products: ProductView[] = results.map(({ product, forecast: f }) => {
      const { fitted: _fitted, ...rest } = f;
      return { ...product, forecast: rest, status: f.status };
    });
    const movements = (
      await c.query<Movement>(
        `SELECT m.id, m.product_id, p.name AS product_name, p.sku, p.unit, m.type,
                m.quantity, m.balance_after, m.reason, m.reference,
                u.name AS user_name, m.occurred_at, m.request_id
         FROM movements m JOIN products p ON p.id = m.product_id
         JOIN users u ON u.id = m.user_id
         ORDER BY m.occurred_at DESC, m.id LIMIT 300`,
      )
    ).rows;
    const dailyRows = (
      await c.query(
        `SELECT to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
                sum(CASE WHEN type='IN' THEN quantity ELSE 0 END)::int AS "in",
                sum(CASE WHEN type='OUT' THEN quantity ELSE 0 END)::int AS "out"
         FROM movements
         WHERE occurred_at >= (now() AT TIME ZONE 'UTC')::date - 29
         GROUP BY 1`,
      )
    ).rows;
    const byDay = new Map(dailyRows.map((r) => [r.date, r]));
    const daily = Array.from({ length: 30 }, (_, i) => {
      const date = utcDay(new Date(now.getTime() - (29 - i) * 86400000));
      const r = byDay.get(date);
      return { date, in: r?.in ?? 0, out: r?.out ?? 0 };
    });
    const alerts: Alert[] = products
      .filter((p) => p.status !== "healthy")
      .map((p) => ({
        product_id: p.id,
        name: p.name,
        sku: p.sku,
        unit: p.unit,
        kind: p.status as Alert["kind"],
        quantity: p.quantity,
        reorder_point: p.forecast.reorderPoint,
        target: p.forecast.target,
        recommended: p.forecast.recommended,
        days_of_cover: p.forecast.daysOfCover,
      }))
      .sort(
        (a, b) =>
          ["out_of_stock", "low_stock", "overstock"].indexOf(a.kind) -
            ["out_of_stock", "low_stock", "overstock"].indexOf(b.kind) ||
          a.name.localeCompare(b.name),
      );
    const count = (s: string) => products.filter((p) => p.status === s).length;
    const ready = results.filter((r) => r.forecast.ready);
    const fb = (
      await c.query(
        "SELECT count(*)::int AS n, avg(ease)::float AS ease, avg(usefulness)::float AS usefulness FROM feedback",
      )
    ).rows[0];
    const metric = (k: keyof Pick<Forecast, "mae" | "rmse" | "mape">) => {
      const m = mean(
        ready.map((r) => r.forecast[k]).filter((v): v is number => v !== null),
      );
      return m === null ? null : Math.round(m * 100) / 100;
    };
    return {
      generatedAt: now.toISOString(),
      processingMs: Math.round((performance.now() - started) * 10) / 10,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      settings,
      products,
      movements,
      alerts,
      daily,
      summary: {
        totalProducts: products.length,
        categories: new Set(products.map((p) => p.category)).size,
        inventoryValue: products.reduce(
          (s, p) => s + p.quantity * p.unit_cost,
          0,
        ),
        outOfStock: count("out_of_stock"),
        lowStock: count("low_stock"),
        overstock: count("overstock"),
        healthy: count("healthy"),
        forecastDemand: Math.round(
          products.reduce(
            (s, p) => s + p.forecast.dailyDemand * settings.review_days,
            0,
          ),
        ),
        forecastReady: ready.length,
      },
      evaluation: {
        products: ready.length,
        mae: metric("mae"),
        rmse: metric("rmse"),
        mape: metric("mape"),
        feedback: {
          responses: fb.n,
          ease: fb.ease === null ? null : Math.round(fb.ease * 100) / 100,
          usefulness:
            fb.usefulness === null
              ? null
              : Math.round(fb.usefulness * 100) / 100,
        },
      },
    };
  }, "REPEATABLE READ");
}

/** Full fitted series for one product, for the forecast chart. */
export async function productSeries(productId: string) {
  return transaction(async (c) => {
    const settings = await loadSettings(c);
    const [result] = await productForecasts(c, settings, new Date(), [
      productId,
    ]);
    return result ?? null;
  }, "REPEATABLE READ");
}
