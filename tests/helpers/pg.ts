import { readdirSync, readFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

/** Starts a throwaway Postgres, applies supabase/migrations/*.sql, and returns a client. */
export async function startDb(port = 54329) {
  const dir = path.join("/tmp", `pg-test-${port}`);
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  const server = new EmbeddedPostgres({ databaseDir: dir, port, user: "postgres", password: "postgres", persistent: false, onLog: () => {} });
  await server.initialise();
  await server.start();
  const client = new pg.Client({ host: "localhost", port, user: "postgres", password: "postgres", database: "postgres" });
  await client.connect();
  const migDir = path.join(process.cwd(), "supabase", "migrations");
  for (const f of readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
    await client.query(readFileSync(path.join(migDir, f), "utf8"));
  }
  return {
    client,
    async stop() {
      await client.end();
      await server.stop();
    },
  };
}
