import pg from "pg";

// Dates are returned as strings so they can be serialized to client components.
pg.types.setTypeParser(1700, (value) => Number(value)); // numeric
pg.types.setTypeParser(20, (value) => Number(value)); // bigint (count)
pg.types.setTypeParser(1184, (value) => new Date(value).toISOString()); // timestamptz

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

declare global {
  var stockalertPool: pg.Pool | undefined;
}

function createPool() {
  return new pg.Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    idleTimeoutMillis: 30000,
  });
}

export const pool: pg.Pool = globalThis.stockalertPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalThis.stockalertPool = pool;

export async function transaction<T>(
  work: (client: pg.PoolClient) => Promise<T>,
  isolation: "READ COMMITTED" | "REPEATABLE READ" = "READ COMMITTED",
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(`BEGIN ISOLATION LEVEL ${isolation}`);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
