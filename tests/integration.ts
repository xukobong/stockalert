import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool } from "../src/lib/db";
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
let cookie = "";
const products: string[] = [];
const emails: string[] = [];
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  session = cookie,
  origin = base,
) {
  return fetch(base + "/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(method !== "GET" ? { Origin: origin } : {}),
      Cookie: session,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function login(email: string, password: string) {
  const r = await request("auth/login", "POST", { email, password }, "");
  assert.equal(r.status, 200, await r.clone().text());
  return r.headers.get("set-cookie")!.split(";")[0];
}
const product = {
  name: "Integration fixture",
  sku: "TEST-" + randomUUID().slice(0, 8),
  category: "Testing",
  unit: "units",
  unit_cost: 12.5,
  reorder_level: 3,
  lead_days: 7,
  opening_quantity: 10,
};
try {
  assert.equal((await request("workspace", "GET", undefined, "")).status, 401);
  cookie = await login(process.env.ADMIN_EMAIL!, process.env.ADMIN_PASSWORD!);
  assert.equal(
    (
      await request(
        "products",
        "POST",
        product,
        cookie,
        "https://untrusted.example",
      )
    ).status,
    403,
  );
  const created = await request("products", "POST", product);
  assert.equal(created.status, 201, await created.clone().text());
  const id = (await created.json()).id;
  products.push(id);
  assert.equal((await request("products", "POST", product)).status, 409);
  assert.equal(
    (
      await request("products", "POST", {
        ...product,
        sku: "BAD",
        unit_cost: -1,
      })
    ).status,
    400,
  );
  const movement = {
    product_id: id,
    type: "OUT",
    quantity: 7,
    reason: "Test issue",
    reference: "",
    request_id: randomUUID(),
  };
  const [a, b] = await Promise.all([
    request("movements", "POST", movement),
    request("movements", "POST", { ...movement, request_id: randomUUID() }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  const good = a.status === 201 ? await a.json() : await b.json();
  const retry = await request("movements", "POST", {
    ...movement,
    request_id: good.request_id,
  });
  assert.equal(retry.status, 201);
  assert.equal((await retry.json()).id, good.id);
  assert.equal(
    (
      await request("movements", "POST", {
        ...movement,
        request_id: good.request_id,
        quantity: 1,
      })
    ).status,
    409,
  );
  const duplicate = {
    product_id: id,
    type: "IN",
    quantity: 2,
    reason: "Duplicate retry",
    reference: "",
    request_id: randomUUID(),
  };
  const duplicateResults = await Promise.all([
    request("movements", "POST", duplicate),
    request("movements", "POST", duplicate),
  ]);
  assert.deepEqual(
    duplicateResults.map((r) => r.status),
    [201, 201],
  );
  const state = await (await request("workspace")).json();
  assert.equal(
    state.products.find((p: { id: string }) => p.id === id).quantity,
    5,
  );
  assert.equal((await request("products/" + id, "DELETE")).status, 409);
  const password = "Integration-only-" + randomUUID();
  for (const role of ["viewer", "manager"]) {
    const email = `${role}-${randomUUID()}@test.local`;
    emails.push(email);
    assert.equal(
      (
        await request("users", "POST", {
          name: "Integration " + role,
          email,
          role,
          password,
        })
      ).status,
      201,
    );
    const roleCookie = await login(email, password);
    assert.equal(
      (await request("workspace", "GET", undefined, roleCookie)).status,
      200,
    );
    assert.equal(
      (await request("users", "GET", undefined, roleCookie)).status,
      403,
    );
    assert.equal(
      (
        await request(
          "settings",
          "PATCH",
          {
            organization: "Forbidden",
            alpha: 0.3,
            review_days: 14,
            service_z: 1.65,
          },
          roleCookie,
        )
      ).status,
      403,
    );
    if (role === "viewer")
      assert.equal(
        (
          await request(
            "movements",
            "POST",
            { ...duplicate, request_id: randomUUID() },
            roleCookie,
          )
        ).status,
        403,
      );
    else
      assert.equal(
        (
          await request(
            "products/" + id,
            "PATCH",
            { ...product, name: "=Formula test" },
            roleCookie,
          )
        ).status,
        200,
      );
    assert.equal(
      (
        await request(
          "feedback",
          "POST",
          { ease: 4, usefulness: 5, comments: "Integration fixture" },
          roleCookie,
        )
      ).status,
      200,
    );
    const uid = (
      await pool.query("SELECT id FROM users WHERE email=$1", [email])
    ).rows[0].id;
    assert.equal(
      (await request("users/" + uid, "PATCH", { role, active: false })).status,
      200,
    );
    assert.equal(
      (await request("workspace", "GET", undefined, roleCookie)).status,
      401,
    );
  }
  for (const kind of ["inventory", "movements", "forecast"]) {
    const r = await request("reports?kind=" + kind + "&from=&to=");
    assert.equal(r.status, 200, await r.clone().text());
    assert.match(r.headers.get("content-type")!, /text\/csv/);
    if (kind === "inventory") assert.match(await r.text(), /'=Formula test/);
  }
  assert.equal(
    (await request("reports?kind=movements&from=2026-10-01&to=2026-09-01"))
      .status,
    400,
  );
  assert.equal(
    (
      await request("movements", "POST", {
        ...movement,
        quantity: 5,
        request_id: randomUUID(),
      })
    ).status,
    201,
  );
  assert.equal((await request("products/" + id, "DELETE")).status, 200);
  assert.equal(
    (
      await request("movements", "POST", {
        ...duplicate,
        request_id: randomUUID(),
      })
    ).status,
    404,
  );
  assert.equal((await request("auth/logout", "POST")).status, 200);
  assert.equal((await request("workspace")).status, 401);
  console.log(
    "Integration checks passed: authentication, CSRF, validation, concurrent withdrawals, retry idempotency, role permissions, session revocation, reports, feedback, archive rules.",
  );
} finally {
  await pool.query("DELETE FROM movements WHERE product_id=ANY($1::uuid[])", [
    products,
  ]);
  await pool.query("DELETE FROM products WHERE id=ANY($1::uuid[])", [products]);
  await pool.query(
    "DELETE FROM feedback WHERE user_id IN (SELECT id FROM users WHERE email=ANY($1::text[]))",
    [emails],
  );
  await pool.query("DELETE FROM users WHERE email=ANY($1::text[])", [emails]);
  await pool.query("DELETE FROM login_attempts WHERE email=ANY($1::text[])", [
    emails,
  ]);
  await pool.end();
}
