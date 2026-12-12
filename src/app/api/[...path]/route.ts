import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { pool, transaction } from "@/lib/db";
import {
  can,
  cookieOptions,
  createSession,
  FAILURE_WINDOW_MINUTES,
  hashToken,
  MAX_FAILURES,
  SESSION_COOKIE,
  userForToken,
  type User,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  loadSettings,
  productForecasts,
  productSeries,
  workspace,
} from "@/lib/data";
import { toCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status });
const text = z.string().trim();
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const productSchema = z.object({
  name: text.min(2).max(120),
  sku: text
    .min(2)
    .max(40)
    .regex(
      /^[A-Za-z0-9._-]+$/,
      "Use letters, numbers, dots, dashes or underscores",
    ),
  category: text.min(2).max(60),
  unit: text.min(1).max(20).default("units"),
  unit_cost: z.coerce.number().min(0).max(1e9),
  reorder_level: z.coerce.number().int().min(0).max(1e6),
  lead_days: z.coerce.number().int().min(1).max(90),
});
const createProductSchema = productSchema.extend({
  opening_quantity: z.coerce.number().int().min(0).max(1e7).default(0),
});
const movementSchema = z.object({
  product_id: z.uuid(),
  type: z.enum(["IN", "OUT"]),
  quantity: z.coerce.number().int().min(1).max(1e7),
  reason: text.min(2).max(200),
  reference: text.max(80).default(""),
  request_id: z.uuid(),
});
const roleSchema = z.enum(["admin", "manager", "viewer"]);
const passwordSchema = z.string().min(12).max(128);
const userSchema = z.object({
  name: text.min(2).max(80),
  email: text.toLowerCase().pipe(z.email()),
  role: roleSchema,
  password: passwordSchema,
});
const userPatchSchema = z.object({
  name: text.min(2).max(80).optional(),
  role: roleSchema.optional(),
  active: z.boolean().optional(),
  password: passwordSchema.optional(),
});
const settingsSchema = z.object({
  organization: text.min(2).max(80),
  alpha: z.coerce.number().gt(0).max(1),
  review_days: z.coerce.number().int().min(1).max(90),
  service_z: z.coerce.number().min(0).max(3),
});
const feedbackSchema = z.object({
  ease: z.coerce.number().int().min(1).max(5),
  usefulness: z.coerce.number().int().min(1).max(5),
  comments: text.max(1000).default(""),
});

async function body<T>(req: NextRequest, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Request body must be JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(
      400,
      `${issue.path.join(".") || "input"}: ${issue.message}`,
    );
  }
  return parsed.data;
}

function checkOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ??
    req.nextUrl.protocol.replace(":", "");
  const allowed = new Set<string>();
  if (process.env.APP_ORIGIN)
    allowed.add(process.env.APP_ORIGIN.replace(/\/$/, ""));
  if (host) allowed.add(`${proto}://${host}`);
  if (!origin || !allowed.has(origin))
    throw new HttpError(403, "Cross-origin request rejected.");
}

async function requireUser(req: NextRequest) {
  const user = await userForToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) throw new HttpError(401, "Sign in to continue.");
  return user;
}
function requireRole(user: User, check: (u: User) => boolean) {
  if (!check(user))
    throw new HttpError(403, "Your role does not allow this action.");
}
const isUnique = (e: unknown) =>
  typeof e === "object" &&
  e !== null &&
  (e as { code?: string }).code === "23505";

// ---------------------------------------------------------------- handlers

async function login(req: NextRequest) {
  const { email, password } = await body(
    req,
    z.object({ email: text.toLowerCase(), password: z.string().max(256) }),
  );
  const attempt = (
    await pool.query(
      `SELECT failures FROM login_attempts
       WHERE email=$1 AND window_start > now() - make_interval(mins => $2)`,
      [email, FAILURE_WINDOW_MINUTES],
    )
  ).rows[0];
  if (attempt && attempt.failures >= MAX_FAILURES)
    throw new HttpError(
      429,
      "Too many failed attempts. Try again in 15 minutes.",
    );
  const user = (
    await pool.query(
      "SELECT id, password_hash FROM users WHERE email=$1 AND active",
      [email],
    )
  ).rows[0];
  // Verify against a dummy hash for unknown users to keep timing similar.
  const ok =
    verifyPassword(password, user?.password_hash ?? DUMMY_HASH) && !!user;
  if (!ok) {
    await pool.query(
      `INSERT INTO login_attempts(email, failures, window_start) VALUES($1, 1, now())
       ON CONFLICT (email) DO UPDATE SET
         failures = CASE WHEN login_attempts.window_start > now() - make_interval(mins => $2)
                         THEN login_attempts.failures + 1 ELSE 1 END,
         window_start = CASE WHEN login_attempts.window_start > now() - make_interval(mins => $2)
                         THEN login_attempts.window_start ELSE now() END`,
      [email, FAILURE_WINDOW_MINUTES],
    );
    throw new HttpError(401, "Incorrect email or password.");
  }
  await pool.query("DELETE FROM login_attempts WHERE email=$1", [email]);
  const token = await createSession(user.id);
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, cookieOptions());
  return res;
}
const DUMMY_HASH = hashPassword(randomUUID());

async function logout(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token)
    await pool.query("DELETE FROM sessions WHERE token_hash=$1", [
      hashToken(token),
    ]);
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
  return res;
}

async function createProduct(req: NextRequest, user: User) {
  requireRole(user, can.edit);
  const p = await body(req, createProductSchema);
  const id = randomUUID();
  try {
    await transaction(async (c) => {
      await c.query(
        `INSERT INTO products(id,name,sku,category,unit,unit_cost,quantity,reorder_level,lead_days)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          id,
          p.name,
          p.sku.toUpperCase(),
          p.category,
          p.unit,
          p.unit_cost,
          p.opening_quantity,
          p.reorder_level,
          p.lead_days,
        ],
      );
      if (p.opening_quantity > 0)
        await c.query(
          `INSERT INTO movements(id,product_id,type,quantity,balance_after,reason,user_id,request_id)
           VALUES($1,$2,'IN',$3,$3,'Opening balance',$4,$5)`,
          [randomUUID(), id, p.opening_quantity, user.id, randomUUID()],
        );
    });
  } catch (e) {
    if (isUnique(e))
      throw new HttpError(409, "A product with this SKU already exists.");
    throw e;
  }
  return json({ id }, 201);
}

async function updateProduct(req: NextRequest, user: User, id: string) {
  requireRole(user, can.edit);
  const p = await body(req, productSchema);
  try {
    const r = await pool.query(
      `UPDATE products SET name=$2, sku=$3, category=$4, unit=$5, unit_cost=$6,
         reorder_level=$7, lead_days=$8 WHERE id=$1 AND NOT archived`,
      [
        id,
        p.name,
        p.sku.toUpperCase(),
        p.category,
        p.unit,
        p.unit_cost,
        p.reorder_level,
        p.lead_days,
      ],
    );
    if (!r.rowCount) throw new HttpError(404, "Product not found.");
  } catch (e) {
    if (isUnique(e))
      throw new HttpError(409, "A product with this SKU already exists.");
    throw e;
  }
  return json({ id });
}

async function archiveProduct(user: User, id: string) {
  requireRole(user, can.edit);
  return transaction(async (c) => {
    const p = (
      await c.query(
        "SELECT quantity FROM products WHERE id=$1 AND NOT archived FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!p) throw new HttpError(404, "Product not found.");
    if (p.quantity > 0)
      throw new HttpError(
        409,
        "Only products with zero stock can be archived. Record a stock-out first.",
      );
    await c.query("UPDATE products SET archived=true WHERE id=$1", [id]);
    return json({ id });
  });
}

async function recordMovement(req: NextRequest, user: User) {
  requireRole(user, can.edit);
  const m = await body(req, movementSchema);
  const result = await transaction(async (c) => {
    // The product row lock serialises concurrent movements and retries.
    const product = (
      await c.query(
        "SELECT quantity, archived FROM products WHERE id=$1 FOR UPDATE",
        [m.product_id],
      )
    ).rows[0];
    const existing = (
      await c.query(
        "SELECT id, product_id, type, quantity, balance_after, reason, reference, occurred_at, request_id FROM movements WHERE request_id=$1",
        [m.request_id],
      )
    ).rows[0];
    if (existing) {
      const same =
        existing.product_id === m.product_id &&
        existing.type === m.type &&
        existing.quantity === m.quantity &&
        existing.reason === m.reason &&
        existing.reference === m.reference;
      if (!same)
        throw new HttpError(
          409,
          "This request ID was already used for a different movement.",
        );
      return existing;
    }
    if (!product || product.archived)
      throw new HttpError(404, "Product not found.");
    const balance =
      product.quantity + (m.type === "IN" ? m.quantity : -m.quantity);
    if (balance < 0)
      throw new HttpError(
        409,
        `Insufficient stock: only ${product.quantity} available.`,
      );
    await c.query("UPDATE products SET quantity=$2 WHERE id=$1", [
      m.product_id,
      balance,
    ]);
    return (
      await c.query(
        `INSERT INTO movements(id,product_id,type,quantity,balance_after,reason,reference,user_id,request_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING id, product_id, type, quantity, balance_after, reason, reference, occurred_at, request_id`,
        [
          randomUUID(),
          m.product_id,
          m.type,
          m.quantity,
          balance,
          m.reason,
          m.reference,
          user.id,
          m.request_id,
        ],
      )
    ).rows[0];
  });
  return json(result, 201);
}

async function listUsers(user: User) {
  requireRole(user, can.administer);
  const { rows } = await pool.query(
    "SELECT id, name, email, role, active, created_at FROM users ORDER BY created_at",
  );
  return json(rows);
}

async function createUser(req: NextRequest, user: User) {
  requireRole(user, can.administer);
  const u = await body(req, userSchema);
  const id = randomUUID();
  try {
    await pool.query(
      "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)",
      [id, u.name, u.email, hashPassword(u.password), u.role],
    );
  } catch (e) {
    if (isUnique(e))
      throw new HttpError(409, "A user with this email already exists.");
    throw e;
  }
  return json({ id }, 201);
}

async function updateUser(req: NextRequest, user: User, id: string) {
  requireRole(user, can.administer);
  const u = await body(req, userPatchSchema);
  return transaction(async (c) => {
    const target = (
      await c.query(
        "SELECT id, role, active FROM users WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!target) throw new HttpError(404, "User not found.");
    const role = u.role ?? target.role;
    const active = u.active ?? target.active;
    if (target.role === "admin" && (role !== "admin" || !active)) {
      const others = (
        await c.query(
          "SELECT count(*)::int AS n FROM users WHERE role='admin' AND active AND id<>$1",
          [id],
        )
      ).rows[0].n;
      if (!others)
        throw new HttpError(
          409,
          "At least one active administrator is required.",
        );
    }
    await c.query(
      `UPDATE users SET name=COALESCE($2,name), role=$3, active=$4,
         password_hash=COALESCE($5,password_hash) WHERE id=$1`,
      [
        id,
        u.name ?? null,
        role,
        active,
        u.password ? hashPassword(u.password) : null,
      ],
    );
    // Any access change revokes existing sessions.
    if (role !== target.role || active !== target.active || u.password)
      await c.query("DELETE FROM sessions WHERE user_id=$1", [id]);
    return json({ id });
  });
}

async function updateSettings(req: NextRequest, user: User) {
  requireRole(user, can.administer);
  const s = await body(req, settingsSchema);
  await pool.query(
    "UPDATE settings SET organization=$1, alpha=$2, review_days=$3, service_z=$4 WHERE id=1",
    [s.organization, s.alpha, s.review_days, s.service_z],
  );
  return json(s);
}

async function feedback(req: NextRequest, user: User) {
  const f = await body(req, feedbackSchema);
  await pool.query(
    "INSERT INTO feedback(id,user_id,ease,usefulness,comments) VALUES($1,$2,$3,$4,$5)",
    [randomUUID(), user.id, f.ease, f.usefulness, f.comments],
  );
  return json({ ok: true });
}

async function report(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const kind = q.get("kind");
  const from = q.get("from") || "";
  const to = q.get("to") || "";
  if ((from && !DATE.test(from)) || (to && !DATE.test(to)))
    throw new HttpError(400, "Dates must use YYYY-MM-DD.");
  if (from && to && from > to)
    throw new HttpError(400, "The start date must not be after the end date.");
  const stamp = new Date().toISOString().slice(0, 10);
  let csv: string;
  if (kind === "inventory") {
    const rows = await transaction(async (c) => {
      const settings = await loadSettings(c);
      return productForecasts(c, settings);
    }, "REPEATABLE READ");
    csv = toCsv(
      [
        "SKU",
        "Product",
        "Category",
        "Unit",
        "Unit cost",
        "Quantity",
        "Stock value",
        "Minimum stock",
        "Lead days",
        "Daily demand",
        "Reorder point",
        "Target stock",
        "Suggested order",
        "Status",
      ],
      rows.map(({ product: p, forecast: f }) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.unit_cost,
        p.quantity,
        p.quantity * p.unit_cost,
        p.reorder_level,
        p.lead_days,
        f.dailyDemand,
        f.reorderPoint,
        f.target,
        f.recommended,
        f.status,
      ]),
    );
  } else if (kind === "movements") {
    const { rows } = await pool.query(
      `SELECT m.occurred_at, p.sku, p.name, m.type, m.quantity, m.balance_after, m.reason, m.reference, u.name AS user_name
       FROM movements m JOIN products p ON p.id=m.product_id JOIN users u ON u.id=m.user_id
       WHERE ($1='' OR m.occurred_at >= $1::date) AND ($2='' OR m.occurred_at < $2::date + 1)
       ORDER BY m.occurred_at, m.id`,
      [from, to],
    );
    csv = toCsv(
      [
        "Occurred at (UTC)",
        "SKU",
        "Product",
        "Type",
        "Quantity",
        "Balance after",
        "Reason",
        "Reference",
        "Recorded by",
      ],
      rows.map((r) => [
        r.occurred_at,
        r.sku,
        r.name,
        r.type,
        r.quantity,
        r.balance_after,
        r.reason,
        r.reference,
        r.user_name,
      ]),
    );
  } else if (kind === "forecast") {
    const rows = await transaction(async (c) => {
      const settings = await loadSettings(c);
      return productForecasts(c, settings);
    }, "REPEATABLE READ");
    csv = toCsv(
      [
        "SKU",
        "Product",
        "Complete days",
        "Ready",
        "Daily forecast",
        "Safety stock",
        "Reorder point",
        "Target stock",
        "Days of cover",
        "MAE",
        "RMSE",
        "MAPE (%)",
      ],
      rows.map(({ product: p, forecast: f }) => [
        p.sku,
        p.name,
        f.observations,
        f.ready ? "yes" : "no",
        f.dailyDemand,
        f.safetyStock,
        f.reorderPoint,
        f.target,
        f.daysOfCover,
        f.mae,
        f.rmse,
        f.mape,
      ]),
    );
  } else throw new HttpError(400, "Unknown report kind.");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="stockalert-${kind}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

async function series(user: User, id: string) {
  void user;
  const result = await productSeries(id);
  if (!result) throw new HttpError(404, "Product not found.");
  return json({ fitted: result.forecast.fitted, forecast: result.forecast });
}

// ---------------------------------------------------------------- routing

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx) {
  const path = (await ctx.params).path;
  const route = path.join("/");
  const method = req.method;
  try {
    if (method !== "GET" && method !== "HEAD") checkOrigin(req);
    if (route === "auth/login" && method === "POST") return await login(req);
    if (route === "auth/logout" && method === "POST") return await logout(req);
    const user = await requireUser(req);
    const [resource, id] = path;
    if (route === "workspace" && method === "GET")
      return json(await workspace(user));
    if (route === "products" && method === "POST")
      return await createProduct(req, user);
    if (resource === "products" && id && path.length === 2) {
      if (method === "PATCH") return await updateProduct(req, user, id);
      if (method === "DELETE") return await archiveProduct(user, id);
    }
    if (resource === "forecasts" && id && method === "GET")
      return await series(user, id);
    if (route === "movements" && method === "POST")
      return await recordMovement(req, user);
    if (route === "users" && method === "GET") return await listUsers(user);
    if (route === "users" && method === "POST")
      return await createUser(req, user);
    if (resource === "users" && id && method === "PATCH")
      return await updateUser(req, user, id);
    if (route === "settings" && method === "PATCH")
      return await updateSettings(req, user);
    if (route === "feedback" && method === "POST")
      return await feedback(req, user);
    if (route === "reports" && method === "GET") return await report(req);
    throw new HttpError(404, "Not found.");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (typeof e === "object" && e && (e as { code?: string }).code === "22P02")
      return json({ error: "Invalid identifier." }, 400);
    console.error(e);
    return json({ error: "Unable to complete the request." }, 500);
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
