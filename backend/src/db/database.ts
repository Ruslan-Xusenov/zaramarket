import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Pool, PoolClient, types } from 'pg';
import { env } from '../config/env';

// Ensure PostgreSQL COUNT/SUM/NUMERIC come back as JS numbers like SQLite
types.setTypeParser(20, (val: string) => Number.parseInt(val, 10));
types.setTypeParser(1700, (val: string) => Number.parseFloat(val));

export type DbDialect = 'sqlite' | 'postgres';
export type SqlParam = string | number | null;

export interface DbClient {
  readonly dialect: DbDialect;
  get<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T | undefined>;
  all<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T[]>;
  run(sql: string, ...params: SqlParam[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  close?(): Promise<void>;
}

/**
 * Translates SQLite `?` bind placeholders into PostgreSQL `$1, $2, ...`
 * while ignoring `?` characters inside single-quoted string literals.
 */
export function translateSqlToPostgres(sql: string): string {
  let out = '';
  let paramIndex = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i]!;
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (ch === '?' && !inSingleQuote) {
      paramIndex += 1;
      out += `$${paramIndex}`;
      continue;
    }

    out += ch;
  }

  return out;
}

class SqliteDbClient implements DbClient {
  public readonly dialect: DbDialect = 'sqlite';
  private readonly raw: DatabaseSync;
  private txChain: Promise<void> = Promise.resolve();

  constructor(raw: DatabaseSync) {
    this.raw = raw;
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T | undefined> {
    return this.raw.prepare(sql).get(...params) as T | undefined;
  }

  async all<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T[]> {
    return this.raw.prepare(sql).all(...params) as T[];
  }

  async run(sql: string, ...params: SqlParam[]): Promise<{ changes: number }> {
    const res = this.raw.prepare(sql).run(...params);
    return { changes: Number(res.changes ?? 0) };
  }

  async exec(sql: string): Promise<void> {
    this.raw.exec(sql);
  }

  async runInTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    let releaseLock!: () => void;
    const prev = this.txChain;
    this.txChain = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    await prev;
    try {
      this.raw.exec('BEGIN IMMEDIATE;');
      try {
        const result = await fn(this);
        this.raw.exec('COMMIT;');
        return result;
      } catch (err) {
        try {
          this.raw.exec('ROLLBACK;');
        } catch {
          // Ignore rollback failure if connection closed
        }
        throw err;
      }
    } finally {
      releaseLock();
    }
  }

  async close(): Promise<void> {
    this.raw.close();
  }
}

class PostgresQueryClient implements DbClient {
  public readonly dialect: DbDialect = 'postgres';
  private readonly queryable: Pool | PoolClient;

  constructor(queryable: Pool | PoolClient) {
    this.queryable = queryable;
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T | undefined> {
    const res = await this.queryable.query(translateSqlToPostgres(sql), params);
    return res.rows[0] as T | undefined;
  }

  async all<T = Record<string, unknown>>(
    sql: string,
    ...params: SqlParam[]
  ): Promise<T[]> {
    const res = await this.queryable.query(translateSqlToPostgres(sql), params);
    return res.rows as T[];
  }

  async run(sql: string, ...params: SqlParam[]): Promise<{ changes: number }> {
    const res = await this.queryable.query(translateSqlToPostgres(sql), params);
    return { changes: res.rowCount ?? 0 };
  }

  async exec(sql: string): Promise<void> {
    await this.queryable.query(sql);
  }
}

class PostgresDbClient extends PostgresQueryClient {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    super(pool);
    this.pool = pool;
  }

  async runInTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const tx = new PostgresQueryClient(client);
    try {
      await client.query('BEGIN');
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

let dbInstance: DbClient | null = null;

export function openSqliteDatabase(
  dbPath: string = env.databasePath
): DbClient {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    raw.exec('PRAGMA journal_mode = WAL;');
  }
  raw.exec('PRAGMA synchronous = NORMAL;');
  raw.exec('PRAGMA busy_timeout = 5000;');
  return new SqliteDbClient(raw);
}

export function openPostgresDatabase(
  connectionString: string = env.databaseUrl
): DbClient {
  const pool = new Pool({
    connectionString,
    max: env.databasePoolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: env.databaseSsl
      ? { rejectUnauthorized: env.databaseSslRejectUnauthorized }
      : undefined,
  });
  return new PostgresDbClient(pool);
}

export function openDatabase(dbPath?: string): DbClient {
  if (!dbPath && env.databaseUrl) {
    return openPostgresDatabase(env.databaseUrl);
  }
  return openSqliteDatabase(dbPath ?? env.databasePath);
}

export function getDb(): DbClient {
  if (!dbInstance) {
    dbInstance = openDatabase();
  }
  return dbInstance;
}

export function setDbForTesting(db: DbClient): void {
  dbInstance = db;
}

export async function closeDb(): Promise<void> {
  if (dbInstance) {
    await dbInstance.close?.();
    dbInstance = null;
  }
}

export async function withTransaction<T>(
  db: DbClient,
  fn: (tx: DbClient) => Promise<T>
): Promise<T> {
  if (db instanceof SqliteDbClient) {
    return db.runInTransaction(fn);
  }
  if (db instanceof PostgresDbClient) {
    return db.runInTransaction(fn);
  }
  return fn(db);
}
