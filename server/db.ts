import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import type { PoolClient } from 'pg';

export interface RunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<RunResult>;
}

const databaseUrl = process.env.DATABASE_URL?.trim() || '';
export const isPostgres = databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://');

let sqliteDb: Database.Database | null = null;
let pgPool: Pool | null = null;

function convertPlaceholders(sql: string): string {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function getSqlite(): Database.Database {
  if (!sqliteDb) {
    const rawPath = process.env.SQLITE_PATH?.trim() || './data/gadgetkart.db';
    const resolved = path.resolve(process.cwd(), rawPath);
    const dir = path.dirname(resolved);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    sqliteDb = new Database(resolved);
    sqliteDb.pragma('journal_mode = WAL');
    sqliteDb.pragma('foreign_keys = ON');
  }
  return sqliteDb;
}

function getPgPool(): Pool {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: databaseUrl,
      ssl: process.env.PGSSL === 'disable' ? false : process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pgPool;
}

function makePgExecutor(client: PoolClient | Pool): DbExecutor {
  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const converted = convertPlaceholders(sql);
      const res = await client.query(converted, params);
      return res.rows as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const converted = convertPlaceholders(sql);
      const res = await client.query(converted, params);
      return (res.rows[0] as T | undefined);
    },
    async run(sql: string, params: unknown[] = []): Promise<RunResult> {
      let converted = convertPlaceholders(sql).trim();
      const isInsert = /^insert\s+into\s+/i.test(converted);
      const hasReturning = /\breturning\b/i.test(converted);
      if (isInsert && !hasReturning && !/\bon\s+conflict\s+do\s+nothing\b/i.test(converted)) {
        converted = `${converted} RETURNING id`;
      }
      const res = await client.query(converted, params);
      const insertedId = res.rows[0]?.id ? Number(res.rows[0].id) : 0;
      return {
        lastInsertRowid: insertedId,
        changes: res.rowCount ?? 0,
      };
    },
  };
}

function makeSqliteExecutor(dbInstance: Database.Database): DbExecutor {
  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = dbInstance.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const stmt = dbInstance.prepare(sql);
      return stmt.get(...params) as T | undefined;
    },
    async run(sql: string, params: unknown[] = []): Promise<RunResult> {
      const stmt = dbInstance.prepare(sql);
      const info = stmt.run(...params);
      return {
        lastInsertRowid: Number(info.lastInsertRowid || 0),
        changes: info.changes,
      };
    },
  };
}

export const db: DbExecutor & {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  execRaw(sql: string): Promise<void>;
} = {
  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (isPostgres) {
      return makePgExecutor(getPgPool()).query<T>(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).query<T>(sql, params);
  },

  async get<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    if (isPostgres) {
      return makePgExecutor(getPgPool()).get<T>(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).get<T>(sql, params);
  },

  async run(sql: string, params: unknown[] = []): Promise<RunResult> {
    if (isPostgres) {
      return makePgExecutor(getPgPool()).run(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).run(sql, params);
  },

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    if (isPostgres) {
      const client = await getPgPool().connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makePgExecutor(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      const sqlite = getSqlite();
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(makeSqliteExecutor(sqlite));
        sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    }
  },

  async execRaw(sql: string): Promise<void> {
    if (isPostgres) {
      await getPgPool().query(sql);
    } else {
      getSqlite().exec(sql);
    }
  },
};
