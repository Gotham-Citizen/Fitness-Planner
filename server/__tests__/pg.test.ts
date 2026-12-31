// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pgState = vi.hoisted(() => ({
  clientConfigs: [] as unknown[],
  poolConfigs: [] as unknown[],
  clientQuery: vi.fn(),
  clientConnect: vi.fn(),
  clientEnd: vi.fn(),
  poolQuery: vi.fn(),
  poolConnect: vi.fn(),
  poolEnd: vi.fn(),
  poolOn: vi.fn(),
  typeParsers: new Map<number, (value: string) => unknown>(),
}));

vi.mock("pg", () => {
  class Client {
    config: unknown;

    constructor(config: unknown) {
      this.config = config;
      pgState.clientConfigs.push(config);
    }

    connect() {
      return pgState.clientConnect();
    }

    query(text: string, values?: unknown[]) {
      return pgState.clientQuery(text, values);
    }

    end() {
      return pgState.clientEnd();
    }
  }

  class Pool {
    config: unknown;

    constructor(config: unknown) {
      this.config = config;
      pgState.poolConfigs.push(config);
    }

    on(...args: unknown[]) {
      return pgState.poolOn(...args);
    }

    query(text: string, values?: unknown[]) {
      return pgState.poolQuery(text, values);
    }

    connect() {
      return pgState.poolConnect();
    }

    end() {
      return pgState.poolEnd();
    }
  }

  return {
    default: {
      Client,
      Pool,
      types: {
        setTypeParser: (id: number, parser: (value: string) => unknown) => {
          pgState.typeParsers.set(id, parser);
        },
      },
    },
  };
});

import { closePool, getDatabase, runWithDatabase, toPgPlaceholders } from "../pg";

const savedDatabaseUrl = process.env.DATABASE_URL;
const savedDatabaseUrlUnpooled = process.env.DATABASE_URL_UNPOOLED;
const savedPgPoolMax = process.env.PG_POOL_MAX;

const result = (rows: unknown[] = [], rowCount: number | null = null) => ({ rows, rowCount });

describe("server postgres adapter", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    pgState.clientConfigs.length = 0;
    pgState.poolConfigs.length = 0;
    pgState.clientConnect.mockResolvedValue(undefined);
    pgState.clientEnd.mockResolvedValue(undefined);
    pgState.poolEnd.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await closePool();
    if (savedDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedDatabaseUrl;
    if (savedDatabaseUrlUnpooled === undefined) delete process.env.DATABASE_URL_UNPOOLED;
    else process.env.DATABASE_URL_UNPOOLED = savedDatabaseUrlUnpooled;
    if (savedPgPoolMax === undefined) delete process.env.PG_POOL_MAX;
    else process.env.PG_POOL_MAX = savedPgPoolMax;
  });

  it("registers the BIGINT parser as a number", () => {
    const parser = pgState.typeParsers.get(20);
    expect(parser?.("42")).toBe(42);
  });

  it("converts question-mark placeholders outside quoted SQL", () => {
    expect(toPgPlaceholders("SELECT * FROM t WHERE a = ? AND b = ?")).toBe(
      "SELECT * FROM t WHERE a = $1 AND b = $2",
    );
    expect(toPgPlaceholders("SELECT 'what?' AS q, \"col?\" FROM t")).toBe(
      "SELECT 'what?' AS q, \"col?\" FROM t",
    );
    expect(toPgPlaceholders("SELECT 'it''s ?' AS q, ? AS x")).toBe(
      "SELECT 'it''s ?' AS q, $1 AS x",
    );
    expect(toPgPlaceholders("SELECT 1")).toBe("SELECT 1");
  });

  it("runs a request-scoped Hyperdrive client and closes it after use", async () => {
    pgState.clientQuery.mockImplementation(async (sql: string) => {
      if (sql.startsWith("SELECT $1 AS a")) return result([{ a: "1" }], 1);
      if (sql.startsWith("SELECT $1 AS b")) return result([{ b: "2" }], 1);
      return result([], 3);
    });

    const value = await runWithDatabase(
      { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
      async () => {
        const db = getDatabase();
        expect(getDatabase()).toBe(db);
        const nested = await runWithDatabase(
          { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
          () => "nested",
        );
        expect(nested).toBe("nested");

        const first = await db.prepare("SELECT ? AS a").bind(1).first<{ a: string }>();
        const all = await db.prepare("SELECT ? AS b").bind(2).all<{ b: string }>();
        const run = await db.prepare("DELETE FROM t WHERE id = ?").bind(3).run();
        return { first, all, run };
      },
    );

    expect(value).toEqual({
      first: { a: "1" },
      all: { results: [{ b: "2" }], success: true, meta: { changes: 1 } },
      run: { results: [], success: true, meta: { changes: 3 } },
    });
    expect(pgState.clientConfigs).toEqual([{ connectionString: "postgres://hyperdrive.example/db" }]);
    expect(pgState.clientConnect).toHaveBeenCalledTimes(1);
    expect(pgState.clientQuery).toHaveBeenCalledWith("SELECT $1 AS a", [1]);
    expect(pgState.clientQuery).toHaveBeenCalledWith("SELECT $1 AS b", [2]);
    expect(pgState.clientQuery).toHaveBeenCalledWith("DELETE FROM t WHERE id = $1", [3]);
    expect(pgState.clientEnd).toHaveBeenCalledTimes(1);
  });

  it("stays lazy when the request never touches the database", async () => {
    const value = await runWithDatabase(
      { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
      () => "ok",
    );
    expect(value).toBe("ok");
    expect(pgState.clientConnect).not.toHaveBeenCalled();
    expect(pgState.clientEnd).not.toHaveBeenCalled();
  });

  it("closes the Hyperdrive client when the callback throws", async () => {
    pgState.clientQuery.mockResolvedValue(result([{ ok: 1 }], 1));
    await expect(
      runWithDatabase(
        { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
        async () => {
          await getDatabase().prepare("SELECT 1").first();
          throw new Error("boom");
        },
      ),
    ).rejects.toThrow("boom");
    expect(pgState.clientConnect).toHaveBeenCalledTimes(1);
    expect(pgState.clientEnd).toHaveBeenCalledTimes(1);
  });

  it("returns null from first() when no rows exist", async () => {
    pgState.clientQuery.mockResolvedValue(result([], 0));
    const first = await runWithDatabase(
      { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
      () => getDatabase().prepare("SELECT 1").first(),
    );
    expect(first).toBeNull();
  });

  it("runs local pool batches in a transaction and releases the client", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/fitness";
    const pooledQuery = vi.fn(async (sql: string) => {
      if (sql.startsWith("BEGIN") || sql.startsWith("COMMIT") || sql.startsWith("ROLLBACK")) {
        return result([], null);
      }
      if (sql.startsWith("UPDATE")) return result([], 2);
      return result([{ ok: 1 }], 1);
    });
    const release = vi.fn();
    pgState.poolConnect.mockResolvedValue({ query: pooledQuery, release });
    pgState.poolQuery.mockImplementation(async () => result([], 0));
    pgState.poolEnd.mockResolvedValue(undefined);

    const output = await runWithDatabase(undefined, async () => {
      const db = getDatabase();
      expect(db).toBe(getDatabase());
      expect(await db.batch([])).toEqual([]);
      const results = await db.batch([
        db.prepare("UPDATE t SET a = ? WHERE id = ?").bind("x", 1),
        db.prepare("SELECT ? AS ok").bind(2),
      ]);
      await db.exec("VACUUM");
      return results;
    });

    expect(output).toEqual([
      { results: [], success: true, meta: { changes: 2 } },
      { results: [{ ok: 1 }], success: true, meta: { changes: 1 } },
    ]);
    expect(pooledQuery.mock.calls.map((call) => call[0])).toEqual([
      "BEGIN",
      "UPDATE t SET a = $1 WHERE id = $2",
      "SELECT $1 AS ok",
      "COMMIT",
    ]);
    expect(pooledQuery).toHaveBeenCalledWith("UPDATE t SET a = $1 WHERE id = $2", ["x", 1]);
    expect(release).toHaveBeenCalledTimes(1);
    expect(pgState.poolQuery).toHaveBeenCalledWith("VACUUM", undefined);
    expect(pgState.poolConfigs).toEqual([
      expect.objectContaining({
        connectionString: "postgres://user:pass@localhost:5432/fitness",
        max: 10,
      }),
    ]);
    expect(pgState.poolOn).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("rolls back a failed batch and rejects foreign statements", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/fitness";
    const pooledQuery = vi.fn(async (sql: string) => {
      if (sql.startsWith("BEGIN") || sql.startsWith("ROLLBACK")) return result([], null);
      if (sql.startsWith("SELECT bad")) throw new Error("bad statement");
      return result([], 1);
    });
    const release = vi.fn();
    pgState.poolConnect.mockResolvedValue({ query: pooledQuery, release });
    pgState.poolEnd.mockResolvedValue(undefined);

    await runWithDatabase(undefined, async () => {
      const db = getDatabase();
      await expect(
        db.batch([
          db.prepare("SELECT 1"),
          db.prepare("SELECT bad"),
        ]),
      ).rejects.toThrow("bad statement");
      await expect(
        db.batch([{ bind: () => { throw new Error("unused"); } } as never]),
      ).rejects.toThrow("batch() accepts statements created by prepare()");
    });

    expect(pooledQuery.mock.calls.map((call) => call[0])).toEqual([
      "BEGIN",
      "SELECT 1",
      "SELECT bad",
      "ROLLBACK",
      "BEGIN",
      "ROLLBACK",
    ]);
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("runs batches on the lazy Hyperdrive client without a pool", async () => {
    pgState.clientQuery.mockResolvedValue(result([], null));

    const output = await runWithDatabase(
      { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
      async () => {
        const db = getDatabase();
        return db.batch([
          db.prepare("UPDATE t SET a = ? WHERE id = ?").bind("x", 1),
          db.prepare("DELETE FROM t WHERE id = ?").bind(2),
        ]);
      },
    );

    expect(output).toEqual([
      { results: [], success: true, meta: { changes: 0 } },
      { results: [], success: true, meta: { changes: 0 } },
    ]);
    expect(pgState.clientQuery.mock.calls.map((call) => call[0])).toEqual([
      "BEGIN",
      "UPDATE t SET a = $1 WHERE id = $2",
      "DELETE FROM t WHERE id = $1",
      "COMMIT",
    ]);
    expect(pgState.clientConnect).toHaveBeenCalledTimes(1);
    expect(pgState.clientEnd).toHaveBeenCalledTimes(1);
    expect(pgState.poolConfigs).toEqual([]);
  });

  it("reuses the cached remote pool, enables SSL and reports pool errors", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@db.example.com/fitness";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const first = getDatabase();
    const second = getDatabase();
    const viaRequest = await runWithDatabase(undefined, () => getDatabase());

    expect(second).toBe(first);
    expect(viaRequest).toBe(first);
    expect(pgState.poolConfigs).toHaveLength(1);
    expect(pgState.poolConfigs[0]).toMatchObject({
      ssl: { rejectUnauthorized: false },
      max: 10,
    });
    const onError = pgState.poolOn.mock.calls[0][1] as (err: Error) => void;
    onError(new Error("pool broke"));
    expect(errorSpy).toHaveBeenCalledWith("PostgreSQL pool error:", expect.any(Error));
    errorSpy.mockRestore();
  });

  it("leaves SSL unset when the remote URL sets sslmode", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@db.example.com/fitness?sslmode=require";
    getDatabase();
    expect(pgState.poolConfigs[0]).not.toHaveProperty("ssl");
  });

  it("keeps the original batch error when rollback also fails", async () => {
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/fitness";
    const pooledQuery = vi.fn(async (sql: string) => {
      if (sql.startsWith("BEGIN")) return result([], null);
      if (sql.startsWith("SELECT bad")) throw new Error("bad statement");
      if (sql.startsWith("ROLLBACK")) throw new Error("rollback failed");
      return result([], 1);
    });
    const release = vi.fn();
    pgState.poolConnect.mockResolvedValue({ query: pooledQuery, release });

    await expect(
      runWithDatabase(undefined, async () => {
        const db = getDatabase();
        await db.batch([db.prepare("SELECT bad")]);
      }),
    ).rejects.toThrow("bad statement");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("keeps the callback error when closing the Hyperdrive client fails", async () => {
    pgState.clientQuery.mockResolvedValue(result([{ ok: 1 }], 1));
    pgState.clientEnd.mockRejectedValue(new Error("end failed"));

    await expect(
      runWithDatabase(
        { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
        async () => {
          await getDatabase().prepare("SELECT 1").first();
          throw new Error("boom");
        },
      ),
    ).rejects.toThrow("boom");
    expect(pgState.clientEnd).toHaveBeenCalledTimes(1);
  });

  it("fails with a clear error when no connection string is configured", () => {
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_UNPOOLED;
    expect(() => getDatabase()).toThrow("Neon connection string is not set");
  });

  it("falls back to DATABASE_URL_UNPOOLED and PG_POOL_MAX for the pool", async () => {
    delete process.env.DATABASE_URL;
    process.env.DATABASE_URL_UNPOOLED = "postgres://user:pass@db.example.com/fitness";
    process.env.PG_POOL_MAX = "25";

    const first = getDatabase();
    const second = getDatabase();
    expect(second).toBe(first);
    expect(pgState.poolConfigs).toHaveLength(1);
    expect(pgState.poolConfigs[0]).toMatchObject({
      connectionString: "postgres://user:pass@db.example.com/fitness",
      max: 25,
      ssl: { rejectUnauthorized: false },
    });
  });

  it("chooses the SSL option from the host and sslmode", async () => {
    const cases: Array<[string, boolean]> = [
      ["postgres://user:pass@localhost:5432/fitness", false],
      ["postgres://user:pass@127.0.0.1:5432/fitness", false],
      ["postgres://user:pass@[::1]:5432/fitness", false],
      ["postgres://user:pass@localhost:5432/fitness?sslmode=disable", false],
      ["postgres://user:pass@db.example.com/fitness?sslmode=require", false],
      ["postgres://user:pass@db.example.com/fitness", true],
    ];
    for (const [url, expectsSsl] of cases) {
      await closePool();
      pgState.poolConfigs.length = 0;
      process.env.DATABASE_URL = url;
      getDatabase();
      expect(pgState.poolConfigs).toHaveLength(1);
      if (expectsSsl) {
        expect(pgState.poolConfigs[0]).toMatchObject({ ssl: { rejectUnauthorized: false } });
      } else {
        expect(pgState.poolConfigs[0]).not.toHaveProperty("ssl");
      }
    }
  });

  it("treats a null rowCount as zero changes", async () => {
    pgState.clientQuery.mockResolvedValue(result([], null));
    const run = await runWithDatabase(
      { HYPERDRIVE: { connectionString: "postgres://hyperdrive.example/db" } },
      () => getDatabase().prepare("DELETE FROM t").run(),
    );
    expect(run.meta.changes).toBe(0);
  });
});
