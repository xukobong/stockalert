import { spawnSync } from "node:child_process";

// Preview branches must explicitly opt in with their own isolated database.
const enabled =
  process.env.VERCEL_ENV === "production" ||
  (process.env.VERCEL_ENV === "preview" &&
    process.env.INIT_PREVIEW_DATABASE === "true");
if (!enabled) {
  console.log(
    "Database initialization skipped outside production (preview opt-in is available).",
  );
  process.exit(0);
}
const runtimeUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!runtimeUrl)
  throw new Error(
    "Set DATABASE_URL (or POSTGRES_URL) in Vercel environment variables.",
  );
const connectionString =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_URL_NON_POOLING ||
  runtimeUrl;
const env = { ...process.env, DATABASE_URL: connectionString };
for (const script of ["scripts/migrate.ts", "scripts/seed.ts"]) {
  const args = ["--import", "tsx", script];
  if (script.endsWith("seed.ts") && process.env.SEED_SAMPLE_DATA === "false")
    args.push("--empty");
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("Deployment database initialization completed.");
