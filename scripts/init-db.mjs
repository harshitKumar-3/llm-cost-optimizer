import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvFileIfPresent(filePath) {
  if (!existsSync(filePath)) {
    return;
  }

  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  const rootDir = process.cwd();
  loadEnvFileIfPresent(path.join(rootDir, ".env.local"));
  loadEnvFileIfPresent(path.join(rootDir, ".env"));

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error(
      "DATABASE_URL is missing. Set DATABASE_URL in .env.local before initializing Neon PostgreSQL.",
    );
    process.exit(1);
  }

  const migrationsDir = path.join(rootDir, "src", "lib", "db", "migrations");
  const migrationFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const sql = neon(databaseUrl);
  let totalStatements = 0;

  for (const fileName of migrationFiles) {
    const rawSql = readFileSync(path.join(migrationsDir, fileName), "utf8");
    const withoutComments = rawSql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    const statements = withoutComments
      .split(/;\s*(?:\r?\n|$)/)
      .map((stmt) => stmt.trim())
      .filter((stmt) => stmt.length > 0);

    for (const statement of statements) {
      await sql.query(statement);
      totalStatements += 1;
    }
  }

  console.log(
    `Neon PostgreSQL schema initialized (${migrationFiles.length} migrations, ${totalStatements} DDL statements applied).`,
  );
}

main().catch((error) => {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "UNKNOWN";
  console.error(`Failed to initialize Neon PostgreSQL schema (code: ${code}).`);
  process.exit(1);
});
