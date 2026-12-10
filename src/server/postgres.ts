import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";

const processStore = globalThis as typeof globalThis & {
  microEmpaquesPostgres?: { pool: Pool; schema?: Promise<void> };
};

function connection() {
  if (processStore.microEmpaquesPostgres)
    return processStore.microEmpaquesPostgres;

  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSL_CA } =
    process.env;
  const port = Number(DB_PORT || 5432);
  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD)
    throw new Error("Completa DB_HOST, DB_NAME, DB_USER y DB_PASSWORD.");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("DB_PORT debe ser un puerto válido.");

  const pool = new Pool({
    host: DB_HOST,
    port,
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    ssl: DB_SSL_CA ? { ca: readFileSync(DB_SSL_CA, "utf8") } : true,
    max: 4,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  pool.on("error", (error: NodeJS.ErrnoException) => {
    console.error("Error en una conexión inactiva de PostgreSQL.", error.code);
  });
  return (processStore.microEmpaquesPostgres = { pool });
}

async function inTransaction<T>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<T>,
) {
  const client = await pool.connect();
  let discard: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = new Error("No se pudo revertir la transacción.");
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function lockPlant(client: PoolClient) {
  await client.query("SELECT pg_advisory_xact_lock(127223122, 4173)");
}

export function postgresPool() {
  return connection().pool;
}

export async function plantDatabase() {
  const store = connection();
  await (store.schema ??= inTransaction(store.pool, async (client) => {
    await lockPlant(client);
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS micro_empaques;
      CREATE TABLE IF NOT EXISTS micro_empaques.plant_revisions (
        revision integer PRIMARY KEY,
        snapshot jsonb NOT NULL
      );
      CREATE TABLE IF NOT EXISTS micro_empaques.order_images (
        id text NOT NULL,
        extension text NOT NULL,
        bytes bytea NOT NULL,
        PRIMARY KEY (id, extension)
      );
    `);
  }).catch((error) => {
    delete store.schema;
    throw error;
  }));
  return store.pool;
}

export async function plantTransaction<T>(
  operation: (client: PoolClient) => Promise<T>,
) {
  return inTransaction(await plantDatabase(), operation);
}
