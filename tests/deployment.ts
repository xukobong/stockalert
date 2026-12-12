import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import pg from "pg";

// These checks only create an isolated schema on a local development server.
const url = new URL(process.env.DATABASE_URL!);
assert.ok(
  ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname),
  "Deployment checks require a local database.",
);
const schema = "deploy_test_" + randomUUID().replaceAll("-", "");
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
await client.query(`CREATE SCHEMA "${schema}"`);
url.searchParams.set("options", `-c search_path=${schema}`);
const scoped = new pg.Client({ connectionString: url.toString() });
await scoped.connect();
const env = {
  ...process.env,
  VERCEL_ENV: "production",
  DATABASE_URL: url.toString(),
  DATABASE_URL_UNPOOLED: "",
  POSTGRES_URL_NON_POOLING: "",
  SEED_SAMPLE_DATA: "true",
  ADMIN_EMAIL: "deployment@test.local",
  ADMIN_PASSWORD: "Deployment-test-password-only",
};
function deploy(overrides: Record<string, string> = {}) {
  return new Promise<{ code: number | null; output: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, ["scripts/deploy-db.mjs"], {
        env: { ...env, ...overrides },
      });
      let output = "";
      child.stdout.on("data", (data) => {
        output += data;
      });
      child.stderr.on("data", (data) => {
        output += data;
      });
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, output }));
    },
  );
}
try {
  const preview = await deploy({
    VERCEL_ENV: "preview",
    INIT_PREVIEW_DATABASE: "false",
    DATABASE_URL: "invalid",
  });
  assert.equal(preview.code, 0);
  assert.match(preview.output, /skipped/);
  const missing = await deploy({ DATABASE_URL: "", POSTGRES_URL: "" });
  assert.notEqual(missing.code, 0);
  const first = await deploy();
  assert.equal(first.code, 0, first.output);
  assert.equal(
    Number((await scoped.query("SELECT count(*) FROM products")).rows[0].count),
    12,
  );
  assert.equal(
    Number(
      (await scoped.query("SELECT count(*) FROM schema_migrations")).rows[0]
        .count,
    ),
    2,
  );
  const original = (await scoped.query("SELECT password_hash FROM users"))
    .rows[0].password_hash;
  await scoped.query("UPDATE products SET quantity=77 WHERE sku='GR-001'");
  await scoped.query(
    "UPDATE settings SET organization='Preserve this organization'",
  );
  const repeated = await Promise.all([
    deploy({ ADMIN_EMAIL: "", ADMIN_PASSWORD: "" }),
    deploy({
      ADMIN_EMAIL: "other@test.local",
      ADMIN_PASSWORD: "Different-test-password",
    }),
  ]);
  for (const result of repeated) assert.equal(result.code, 0, result.output);
  assert.equal(
    (await scoped.query("SELECT quantity FROM products WHERE sku='GR-001'"))
      .rows[0].quantity,
    77,
  );
  assert.equal(
    (await scoped.query("SELECT password_hash FROM users")).rows[0]
      .password_hash,
    original,
  );
  assert.equal(
    Number((await scoped.query("SELECT count(*) FROM users")).rows[0].count),
    1,
  );
  assert.equal(
    (await scoped.query("SELECT organization FROM settings")).rows[0]
      .organization,
    "Preserve this organization",
  );
  await scoped.query("DELETE FROM movements");
  await scoped.query("DELETE FROM products");
  const empty = await deploy({ ADMIN_EMAIL: "", ADMIN_PASSWORD: "" });
  assert.equal(empty.code, 0, empty.output);
  assert.equal(
    Number((await scoped.query("SELECT count(*) FROM products")).rows[0].count),
    0,
  );
  await scoped.query(
    "UPDATE schema_migrations SET checksum='tampered' WHERE name='001_initial.sql'",
  );
  assert.notEqual((await deploy()).code, 0);
  // Fresh installation without sample records.
  await scoped.query(
    "DROP TABLE seed_history, schema_migrations, feedback, movements, products, settings, sessions, login_attempts, users CASCADE",
  );
  const adminOnly = await deploy({ SEED_SAMPLE_DATA: "false" });
  assert.equal(adminOnly.code, 0, adminOnly.output);
  assert.equal(
    Number((await scoped.query("SELECT count(*) FROM users")).rows[0].count),
    1,
  );
  assert.equal(
    Number((await scoped.query("SELECT count(*) FROM products")).rows[0].count),
    0,
  );
  console.log(
    "Deployment checks passed: initial population, concurrent repeat deployments, preserved credentials/settings/stock, no reseed after deletion, preview isolation, missing configuration, migration checksums, and admin-only mode.",
  );
} finally {
  await scoped.end();
  await client.query(`DROP SCHEMA "${schema}" CASCADE`);
  await client.end();
}
