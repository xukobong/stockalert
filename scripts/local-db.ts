import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
const db = new EmbeddedPostgres({
  databaseDir: ".pgdata",
  user: "stockalert",
  password: process.env.LOCAL_DB_PASSWORD ?? "stockalert",
  port: 5433,
  persistent: true,
});
if (!existsSync(".pgdata/PG_VERSION")) await db.initialise();
await db.start();
try {
  await db.createDatabase("stockalert");
} catch (error) {
  if (!(error instanceof Error) || !error.message.includes("already exists"))
    throw error;
}
console.log(
  "Local PostgreSQL ready on 127.0.0.1:5433. Keep this terminal open.",
);
const shutdown = async () => {
  await db.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 60000);
