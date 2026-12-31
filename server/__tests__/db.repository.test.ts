// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake Database. Each test sets `handlers`: a function that gets the SQL
// text and bound values and returns the rows (or run result) to give back.
type HandlerResult = { rows?: unknown[]; results?: unknown[]; changes?: number };
type Handler = (sql: string, values: unknown[]) => HandlerResult;

const fake = vi.hoisted(() => ({
  handler: null as null | ((sql: string, values: unknown[]) => HandlerResult),
  calls: [] as Array<{ sql: string; values: unknown[] }>,
}));

vi.mock("../pg", () => {
  const makeStatement = (sql: string) => {
    const run = () => {
      fake.calls.push({ sql, values: statement.values });
      return fake.handler ? fake.handler(sql, statement.values) : { rows: [], changes: 0 };
    };
    const statement = {
      sql,
      values: [] as unknown[],
      bind(...v: unknown[]) {
        statement.values = v;
        return statement;
      },
      async first() {
        return (run().rows ?? [])[0] ?? null;
      },
      async all() {
        const out = run();
        return { results: "results" in out ? out.results : (out.rows ?? []), success: true, meta: { changes: 0 } };
      },
      async run() {
        const out = run();
        return { results: [], success: true, meta: { changes: out.changes ?? 0 } };
      },
    };
    return statement;
  };
  return {
    getDatabase: () => ({
      prepare: (sql: string) => makeStatement(sql),
      // Record each statement's SQL and values, as if it ran in order.
      batch: async (statements: Array<{ sql?: string; values?: unknown[] }>) =>
        statements.map((s) => {
          fake.calls.push({ sql: s.sql ?? "", values: s.values ?? [] });
          return fake.handler ? fake.handler(s.sql ?? "", s.values ?? []) : { changes: 0 };
        }),
      exec: async () => {},
    }),
  };
});

import db from "../db";

const setHandler = (h: Handler | null) => {
  fake.handler = h;
};

const lastCall = () => fake.calls[fake.calls.length - 1];

beforeEach(() => {
  fake.handler = null;
  fake.calls = [];
});

const exerciseRow = (overrides: Record<string, unknown> = {}) => ({
  id: "ex-1",
  name: "Squat",
  name_zh: null,
  name_es: null,
  name_pinyin: null,
  name_initials: "sq",
  category: "legs",
  target: "quads",
  equipment: "barbell",
  muscle_group: null,
  secondary_muscles: "[]",
  image: null,
  gif_url: null,
  difficulty: 2,
  user_id: null,
  ...overrides,
});

describe("db repository: exercises", () => {
  it("getExercises: public scope uses the library filter and no user binding", async () => {
    setHandler(() => ({ rows: [exerciseRow()] }));
    const out = await db.getExercises("user-1", { publicOnly: true });
    expect(lastCall().sql).toContain("WHERE user_id IS NULL ORDER BY name ASC");
    expect(lastCall().values).toEqual([]);
    expect(out).toHaveLength(1);
  });

  it("getExercises: custom scope binds the user id", async () => {
    setHandler(() => ({ rows: [] }));
    await db.getExercises("user-1", { customOnly: true });
    expect(lastCall().sql).toContain("WHERE user_id = ?");
    expect(lastCall().values).toEqual(["user-1"]);
  });

  it("getExercises: custom scope with no user returns an empty list without a query", async () => {
    const out = await db.getExercises(null, { customOnly: true });
    expect(out).toEqual([]);
    expect(fake.calls).toHaveLength(0);
  });

  it("getExercises: default scope includes the user's rows, or only library rows with no user", async () => {
    setHandler(() => ({ rows: [] }));
    await db.getExercises("user-1");
    expect(lastCall().sql).toContain("(user_id IS NULL OR user_id = ?)");
    expect(lastCall().values).toEqual(["user-1"]);

    await db.getExercises(null);
    expect(lastCall().sql).toContain("WHERE user_id IS NULL ORDER BY name ASC");
    expect(lastCall().values).toEqual([]);
  });

  it("listExercisesPage: clamps limit and offset and reports hasMore", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT COUNT")) return { rows: [{ total: 3 }] };
      return { rows: [exerciseRow(), exerciseRow({ id: "ex-2" })] };
    });
    const page = await db.listExercisesPage("user-1", { limit: 2, offset: 0 });
    expect(page.limit).toBe(2);
    expect(page.offset).toBe(0);
    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);

    const bigLimit = await db.listExercisesPage(null, { limit: 9999, offset: -5 });
    expect(bigLimit.limit).toBe(500);
    expect(bigLimit.offset).toBe(0);
  });

  it("listExercisesPage: applies target, category, custom and difficulty filters", async () => {
    setHandler(() => ({ rows: [] }));
    await db.listExercisesPage("user-1", {
      target: " quads ",
      category: "legs",
      custom: true,
      difficulty: "2",
    });
    const sql = lastCall().sql;
    expect(sql).toContain("target = ?");
    expect(sql).toContain("category = ?");
    expect(sql).toContain("user_id IS NOT NULL");
    expect(sql).toContain("COALESCE(difficulty, 1) = ?");
    expect(lastCall().values).toEqual(["user-1", "quads", "legs", 2]);
  });

  it("listExercisesPage: ignores a difficulty that is not a number", async () => {
    setHandler(() => ({ rows: [] }));
    await db.listExercisesPage(null, { difficulty: "abc" });
    expect(lastCall().sql).not.toContain("COALESCE(difficulty, 1) = ?");
  });

  it("listExercisesPage: sorts by difficulty and by Spanish and Chinese names", async () => {
    setHandler(() => ({ rows: [] }));
    // The page query is the one with LIMIT; the count query has no ORDER BY.
    const pageSql = () => fake.calls.filter((c) => c.sql.includes("LIMIT")).pop()!.sql;

    await db.listExercisesPage(null, { sort: "difficulty" });
    expect(pageSql()).toContain("ORDER BY COALESCE(difficulty, 1) ASC");

    await db.listExercisesPage(null, { sort: "alpha", lang: "es" });
    expect(pageSql()).toContain("COALESCE(name_es, name)");

    await db.listExercisesPage(null, { sort: "alpha", lang: "zh" });
    expect(pageSql()).toContain("name_pinyin");
  });

  it("listExercisesPage: equipment 'custom' and an unknown group match the right rows", async () => {
    setHandler(() => ({ rows: [] }));
    await db.listExercisesPage("user-1", { equipment: "custom" });
    expect(lastCall().sql).toContain("user_id IS NOT NULL");

    await db.listExercisesPage(null, { equipment: "no-such-group-key" });
    expect(lastCall().sql).toContain("0 = 1");
  });

  it("listExercisesPage: 'other' equipment excludes the known raw values", async () => {
    setHandler(() => ({ rows: [] }));
    await db.listExercisesPage(null, { equipment: "other" });
    expect(lastCall().sql).toContain("NOT IN");
  });

  it("listExercisesPage: body weight equipment also matches blank equipment", async () => {
    setHandler(() => ({ rows: [] }));
    await db.listExercisesPage(null, { equipment: "body weight" });
    expect(lastCall().sql).toContain("equipment IS NULL OR TRIM(equipment) = ''");
  });

  it("getExercise: returns the library row, and hides another user's custom row", async () => {
    setHandler(() => ({ rows: [exerciseRow()] }));
    expect(await db.getExercise("ex-1", "user-1")).not.toBeNull();

    setHandler(() => ({ rows: [exerciseRow({ user_id: "user-2" })] }));
    expect(await db.getExercise("ex-1", "user-1")).toBeNull();

    setHandler(() => ({ rows: [exerciseRow({ user_id: "user-1" })] }));
    expect(await db.getExercise("ex-1", "user-1")).not.toBeNull();

    setHandler(() => ({ rows: [] }));
    expect(await db.getExercise("missing", "user-1")).toBeNull();
  });

  it("createExercise: rejects missing name, category or target", async () => {
    await expect(db.createExercise("user-1", { name: " ", category: "legs", target: "quads" } as never)).rejects.toThrow(
      "name, category, and target are required",
    );
    await expect(db.createExercise("user-1", { name: "A", category: 1, target: "x" } as never)).rejects.toThrow(
      "required",
    );
  });

  it("createExercise: inserts a custom row with trimmed fields and returns it", async () => {
    setHandler((sql) => {
      if (sql.startsWith("INSERT")) return { changes: 1 };
      return { rows: [exerciseRow({ id: "custom-x", user_id: "user-1" })] };
    });
    const out = await db.createExercise("user-1", {
      name: " Curl ",
      category: " arms ",
      target: " biceps ",
      equipment: "",
      gifUrl: "",
      instructionSteps: ["Lift", "  ", 5, "Lower"],
      instructionsLang: "zh",
    } as never);
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT"));
    expect(insert).toBeDefined();
    // name, category, target, equipment default, user, gif null, instructions json, steps json
    expect(insert!.values[1]).toBe("Curl");
    expect(insert!.values[2]).toBe("arms");
    expect(insert!.values[3]).toBe("biceps");
    expect(insert!.values[4]).toBe("body weight");
    expect(insert!.values[5]).toBe("user-1");
    expect(insert!.values[6]).toBeNull();
    expect(insert!.values[7]).toBe(JSON.stringify({ zh: "Lift\nLower" }));
    expect(insert!.values[8]).toBe(JSON.stringify({ zh: ["Lift", "Lower"] }));
    expect(out).not.toBeNull();
  });

  it("createExercise: uses explicit instructions text and empty json when there is none", async () => {
    setHandler((sql) => (sql.startsWith("INSERT") ? { changes: 1 } : { rows: [exerciseRow()] }));
    await db.createExercise("user-1", {
      name: "A",
      category: "b",
      target: "c",
      instructions: " Do it ",
    } as never);
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT"))!;
    expect(insert.values[7]).toBe(JSON.stringify({ en: "Do it" }));
    expect(insert.values[8]).toBe("{}");

    fake.calls = [];
    await db.createExercise("user-1", { name: "A", category: "b", target: "c" } as never);
    const bare = fake.calls.find((c) => c.sql.startsWith("INSERT"))!;
    expect(bare.values[7]).toBe("{}");
    expect(bare.values[8]).toBe("{}");
  });

  it("updateExercise: returns null for a row the user does not own", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.updateExercise("user-1", "ex-1", { name: "New" } as never)).toBeNull();
  });

  it("updateExercise: renames, and merges instructions by language", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT")) {
        return { rows: [exerciseRow({ user_id: "user-1", instructions: JSON.stringify({ en: "Old", es: "Hola" }) })] };
      }
      return { changes: 1 };
    });
    await db.updateExercise("user-1", "ex-1", {
      name: " Better ",
      instructions: "New text",
      instructionsLang: "es",
    } as never);
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE"))!;
    expect(update.sql).toContain("name = ?, instructions = ?");
    expect(update.values[0]).toBe("Better");
    expect(update.values[1]).toBe(JSON.stringify({ en: "Old", es: "New text" }));
  });

  it("updateExercise: an empty instruction removes that language only", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT")) {
        return { rows: [exerciseRow({ user_id: "user-1", instructions: JSON.stringify({ en: "A", zh: "B" }) })] };
      }
      return { changes: 1 };
    });
    await db.updateExercise("user-1", "ex-1", { instructions: "  ", instructionsLang: "zh" } as never);
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE"))!;
    expect(update.values[0]).toBe(JSON.stringify({ en: "A" }));
  });

  it("updateExercise: rejects an empty name", async () => {
    setHandler(() => ({ rows: [exerciseRow({ user_id: "user-1" })] }));
    await expect(db.updateExercise("user-1", "ex-1", { name: "  " } as never)).rejects.toThrow("name is required");
  });

  it("updateExercise: with no changes returns the current row and writes nothing", async () => {
    setHandler(() => ({ rows: [exerciseRow({ user_id: "user-1" })] }));
    const out = await db.updateExercise("user-1", "ex-1", {} as never);
    expect(out).not.toBeNull();
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE"))).toBe(false);
  });

  it("deleteExercise: false when the row is missing, true when it is deleted", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.deleteExercise("user-1", "ex-1")).toBe(false);

    setHandler((sql) => {
      if (sql.startsWith("SELECT")) return { rows: [{ id: "ex-1", gif_url: null }] };
      return { changes: 1 };
    });
    expect(await db.deleteExercise("user-1", "ex-1")).toBe(true);
  });

  it("deleteExercise: reports false when no row changed", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT")) return { rows: [{ id: "ex-1", gif_url: null }] };
      return { changes: 0 };
    });
    expect(await db.deleteExercise("user-1", "ex-1")).toBe(false);
  });

  it("deleteGifMedia: skips when the URL has no media id", async () => {
    await db.deleteGifMedia("user-1", "https://example.com/x.gif");
    expect(fake.calls).toHaveLength(0);
  });

  it("deleteGifMedia: keeps the media while another exercise still uses the URL", async () => {
    setHandler(() => ({ rows: [{ refs: 1 }] }));
    await db.deleteGifMedia("user-1", "/api/media/media-1");
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM exercise_media"))).toBe(false);
  });

  it("deleteGifMedia: deletes the media when no exercise uses the URL", async () => {
    setHandler((sql) => (sql.startsWith("SELECT COUNT") ? { rows: [{ refs: 0 }] } : { changes: 1 }));
    await db.deleteGifMedia("user-1", "/api/media/media-1");
    const del = fake.calls.find((c) => c.sql.startsWith("DELETE FROM exercise_media"))!;
    expect(del.values).toEqual(["media-1", "user-1"]);
  });

  it("deleteGifMedia: a cleanup error does not throw", async () => {
    setHandler(() => {
      throw new Error("table missing");
    });
    await expect(db.deleteGifMedia("user-1", "/api/media/media-1")).resolves.toBeUndefined();
  });

  it("createMedia: stores the upload and returns the saved row", async () => {
    setHandler((sql) => (sql.startsWith("INSERT") ? { changes: 1 } : { rows: [{ id: "media-x" }] }));
    const out = await db.createMedia("user-1", "image/gif", "AAAA");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO exercise_media"))!;
    expect(insert.values[0]).toMatch(/^media-/);
    expect(insert.values[1]).toBe("user-1");
    expect(insert.values[2]).toBe("image/gif");
    expect(insert.values[3]).toBe("AAAA");
    expect(out).toEqual({ id: "media-x" });
  });

  it("getMedia and deleteMedia: read and remove by id and owner", async () => {
    setHandler(() => ({ rows: [{ id: "media-1" }] }));
    expect(await db.getMedia("media-1")).toEqual({ id: "media-1" });

    setHandler(() => ({ changes: 1 }));
    expect(await db.deleteMedia("media-1", "user-1")).toBe(true);

    setHandler(() => ({ changes: 0 }));
    expect(await db.deleteMedia("media-1", "user-2")).toBe(false);
  });
});

describe("db repository: users and friends", () => {
  const userRow = (overrides: Record<string, unknown> = {}) => ({
    id: "user-1",
    email: "a@b.co",
    password_hash: "hash",
    created_at: "2026-01-01T00:00:00.000Z",
    gender: "female",
    name: "Ann",
    language: "en",
    bodyweight: 60,
    bodyweight_unit: "kg",
    questionnaire: null,
    questionnaire_updated_at: null,
    meme_mode: "off",
    friend_code: "fp-abc",
    ...overrides,
  });

  it("getUserById and getUserByEmail: return the profile, or null when missing", async () => {
    setHandler(() => ({ rows: [userRow()] }));
    const byId = await db.getUserById("user-1");
    expect(byId).not.toBeNull();
    expect(byId).not.toHaveProperty("passwordHash");

    const byEmail = await db.getUserByEmail("a@b.co");
    expect(byEmail).toMatchObject({ id: "user-1", passwordHash: "hash" });
    expect(lastCall().values).toEqual(["a@b.co"]);

    setHandler(() => ({ rows: [] }));
    expect(await db.getUserById("nobody")).toBeNull();
    expect(await db.getUserByEmail("nobody@b.co")).toBeNull();
  });

  it("createUser: inserts normalized values and returns the saved user", async () => {
    setHandler((sql) => (sql.startsWith("INSERT") ? { changes: 1 } : { rows: [userRow({ id: "new" })] }));
    const out = await db.createUser("a@b.co", "hash", "female", " Ann ", "en", { q: 1 }, 60, "kg", "cat");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO users"))!;
    expect(insert.values[1]).toBe("a@b.co");
    expect(insert.values[2]).toBe("hash");
    expect(insert.values[9]).toBe(JSON.stringify({ q: 1 }));
    expect(insert.values[11]).toBe("cat");
    expect(String(insert.values[12])).toMatch(/^fp-[0-9a-f]{12}$/);
    expect(out).not.toBeNull();
  });

  it("createUser: no questionnaire stores null and no questionnaire time", async () => {
    setHandler((sql) => (sql.startsWith("INSERT") ? { changes: 1 } : { rows: [userRow()] }));
    await db.createUser("a@b.co", "hash");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO users"))!;
    expect(insert.values[9]).toBeNull();
    expect(insert.values[10]).toBeNull();
  });

  it("ensureFriendCode: null for a missing user, keeps an existing code, assigns one when blank", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.ensureFriendCode("nobody")).toBeNull();

    setHandler(() => ({ rows: [{ friend_code: "fp-keep" }] }));
    expect(await db.ensureFriendCode("user-1")).toBe("fp-keep");

    setHandler((sql) => (sql.startsWith("SELECT") ? { rows: [{ friend_code: null }] } : { changes: 1 }));
    const code = await db.ensureFriendCode("user-1");
    expect(code).toMatch(/^fp-/);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE users SET friend_code"))).toBe(true);
  });

  it("getUserByFriendCode: trims and lowercases the code, ignores a blank one", async () => {
    expect(await db.getUserByFriendCode("   ")).toBeNull();
    expect(await db.getUserByFriendCode(42)).toBeNull();
    expect(fake.calls).toHaveLength(0);

    setHandler(() => ({ rows: [userRow()] }));
    expect(await db.getUserByFriendCode("  FP-ABC ")).not.toBeNull();
    expect(lastCall().values).toEqual(["fp-abc"]);
  });

  it("listFriendships: splits friends, incoming and outgoing; skips unknown users", async () => {
    const friendship = (id: string, requester: string, addressee: string, status: string) => ({
      id,
      requester_id: requester,
      addressee_id: addressee,
      status,
      created_at: "2026-01-01",
      updated_at: "2026-01-02",
    });
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM friendships")) {
        return {
          rows: [
            friendship("f1", "user-1", "user-2", "accepted"),
            friendship("f2", "user-3", "user-1", "pending"),
            friendship("f3", "user-1", "user-4", "pending"),
            friendship("f4", "user-1", "ghost", "accepted"),
          ],
        };
      }
      const id = values[0] as string;
      if (id === "user-2") return { rows: [userRow({ id: "user-2", name: null, email: "b@b.co", friend_code: null })] };
      if (id === "user-3") return { rows: [userRow({ id: "user-3", name: "Cy" })] };
      if (id === "user-4") return { rows: [userRow({ id: "user-4", name: "Di" })] };
      return { rows: [] };
    });
    const out = await db.listFriendships("user-1");
    expect(out.friends.map((f) => f.id)).toEqual(["f1"]);
    expect(out.friends[0].user).toMatchObject({ id: "user-2", name: "b@b.co", friendCode: null });
    expect(out.incoming.map((f) => f.id)).toEqual(["f2"]);
    expect(out.outgoing.map((f) => f.id)).toEqual(["f3"]);
  });

  it("createFriendRequest: rejects self, unknown users, and an existing request", async () => {
    await expect(db.createFriendRequest("user-1", "user-1")).rejects.toMatchObject({ code: "FRIEND_SELF" });
    await expect(db.createFriendRequest("user-1", "")).rejects.toMatchObject({ code: "FRIEND_SELF" });

    setHandler(() => ({ rows: [] }));
    await expect(db.createFriendRequest("user-1", "user-2")).rejects.toMatchObject({ code: "FRIEND_NOT_FOUND" });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [userRow({ id: "user-2" })] };
      if (sql.includes("SELECT id FROM friendships")) return { rows: [{ id: "f0" }] };
      return { rows: [] };
    });
    await expect(db.createFriendRequest("user-1", "user-2")).rejects.toMatchObject({ code: "FRIEND_EXISTS" });
  });

  it("createFriendRequest: inserts a pending request when none exists", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [userRow({ id: "user-2" })] };
      if (sql.includes("SELECT id FROM friendships")) return { rows: [] };
      return { changes: 1 };
    });
    await db.createFriendRequest("user-1", "user-2");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO friendships"))!;
    expect(insert.values[0]).toMatch(/^friend-/);
    expect(insert.values[1]).toBe("user-1");
    expect(insert.values[2]).toBe("user-2");
    expect(insert.values[3]).toBe("pending");
  });

  it("respondFriendRequest: ignores requests not pending for this addressee", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.respondFriendRequest("user-1", "f1", true)).toBeNull();

    setHandler(() => ({
      rows: [{ id: "f1", requester_id: "user-2", addressee_id: "user-3", status: "pending" }],
    }));
    expect(await db.respondFriendRequest("user-1", "f1", true)).toBeNull();
  });

  it("respondFriendRequest: accept marks it accepted, decline deletes it", async () => {
    setHandler((sql) =>
      sql.startsWith("SELECT * FROM friendships")
        ? { rows: [{ id: "f1", requester_id: "user-2", addressee_id: "user-1", status: "pending" }] }
        : { rows: [] },
    );
    await db.respondFriendRequest("user-1", "f1", true);
    expect(fake.calls.some((c) => c.sql.includes("SET status = 'accepted'"))).toBe(true);

    fake.calls = [];
    await db.respondFriendRequest("user-1", "f1", false);
    expect(fake.calls.some((c) => c.sql === "DELETE FROM friendships WHERE id = ?")).toBe(true);
  });

  it("cancelFriendRequest: only the requester can cancel a pending request", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.cancelFriendRequest("user-1", "f1")).toBeNull();

    setHandler((sql) =>
      sql.startsWith("SELECT * FROM friendships")
        ? { rows: [{ id: "f1", requester_id: "user-1", addressee_id: "user-2", status: "pending" }] }
        : { rows: [] },
    );
    await db.cancelFriendRequest("user-1", "f1");
    expect(fake.calls.some((c) => c.sql === "DELETE FROM friendships WHERE id = ?")).toBe(true);
  });

  it("removeFriend: null when nothing changed, a snapshot otherwise", async () => {
    setHandler(() => ({ changes: 0 }));
    expect(await db.removeFriend("user-1", "user-2")).toBeNull();

    setHandler((sql) => (sql.startsWith("DELETE") ? { changes: 1 } : { rows: [] }));
    const out = await db.removeFriend("user-1", "user-2");
    expect(out).toEqual({ friends: [], incoming: [], outgoing: [] });
  });

  it("isAcceptedFriend: true only when an accepted row exists", async () => {
    setHandler(() => ({ rows: [{ id: "f1" }] }));
    expect(await db.isAcceptedFriend("user-1", "user-2")).toBe(true);
    setHandler(() => ({ rows: [] }));
    expect(await db.isAcceptedFriend("user-1", "user-2")).toBe(false);
  });
});

describe("db repository: PK match guards", () => {
  it("createPkMatch: rejects a missing or self friend id", async () => {
    await expect(db.createPkMatch("user-1", "")).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.createPkMatch("user-1", "user-1")).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
  });

  it("createPkMatch: rejects an unknown friend", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.createPkMatch("user-1", "user-2")).rejects.toMatchObject({ code: "PK_NOT_FOUND" });
  });

  it("createPkMatch: rejects a user who is not an accepted friend", async () => {
    setHandler((sql) =>
      sql.startsWith("SELECT * FROM users")
        ? { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] }
        : { rows: [] },
    );
    await expect(db.createPkMatch("user-1", "user-2")).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("getPkMatch: returns null when the match does not exist", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.getPkMatch("user-1", "match-1")).toBeNull();
  });

  it("listPkMatches: returns an empty list when the user has no matches", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.listPkMatches("user-1")).toEqual([]);
  });
});

describe("db repository: throws and throw inbox", () => {
  it("createThrow: validates the target, type and count before any query", async () => {
    await expect(db.createThrow("user-1", { toUserId: "user-1", type: "egg", count: 1 })).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "brick", count: 1 })).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 0 })).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 11 })).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1.5 })).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    expect(fake.calls).toHaveLength(0);
  });

  it("createThrow: rejects an unknown target and a non-friend", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1 })).rejects.toMatchObject({ code: "PK_NOT_FOUND" });

    setHandler((sql) =>
      sql.startsWith("SELECT * FROM users") ? { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] } : { rows: [] },
    );
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1 })).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("createThrow: rejects a matchId that is not a PK between both users", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] };
      if (sql.includes("SELECT id FROM friendships") || sql.includes("status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.includes("FROM pk_participants")) return { rows: [{ user_id: "user-1" }] };
      return { rows: [] };
    });
    await expect(
      db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1, matchId: "m1" }),
    ).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
  });

  it("createThrow: throws INSUFFICIENT_ITEMS when no stock is spent", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] };
      if (sql.includes("status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("UPDATE user_throw_items")) return { changes: 0 };
      return { rows: [] };
    });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "Egg", count: 2 })).rejects.toMatchObject({
      code: "INSUFFICIENT_ITEMS",
    });
    const spend = fake.calls.find((c) => c.sql.startsWith("UPDATE user_throw_items"))!;
    expect(spend.values).toEqual([2, "user-1", "egg", 2]);
  });

  it("createThrow: spends stock, records the throw and returns it", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] };
      if (sql.includes("status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("UPDATE user_throw_items")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM throws")) {
        return { rows: [{ id: "throw-1", from_user_id: "user-1", to_user_id: "user-2", type: "egg", count: 1 }] };
      }
      return { rows: [] };
    });
    const out = await db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1, source: "  gym  " });
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO throws"))!;
    expect(insert.values[1]).toBe("user-1");
    expect(insert.values[4]).toBe("egg");
    expect(insert.values[6]).toBe("gym");
    expect(insert.values[7]).toBeNull();
    expect(out).toMatchObject({ id: "throw-1" });
  });

  it("createThrow: throws when the saved row cannot be read back", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users")) return { rows: [{ id: "user-2", email: "b@b.co", friend_code: "x" }] };
      if (sql.includes("status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("UPDATE user_throw_items")) return { changes: 1 };
      return { rows: [] };
    });
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1 })).rejects.toMatchObject({
      code: "PK_NOT_FOUND",
    });
  });

  it("listThrowInbox: returns unplayed throws for the user", async () => {
    setHandler(() => ({ rows: [{ id: "throw-1", to_user_id: "user-1", type: "rose", count: 1 }] }));
    const out = await db.listThrowInbox("user-1");
    expect(out).toHaveLength(1);
    expect(lastCall().values).toEqual(["user-1"]);
  });

  it("markThrowPlayed: true only when a row changed", async () => {
    setHandler(() => ({ changes: 1 }));
    expect(await db.markThrowPlayed("user-1", "throw-1")).toBe(true);
    setHandler(() => ({ changes: 0 }));
    expect(await db.markThrowPlayed("user-1", "throw-1")).toBe(false);
  });
});

describe("db repository: PK match detail", () => {
  const participant = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "active",
    gender: "male",
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Ann",
    user_email: "ann@example.com",
    user_gender: "male",
    ...overrides,
  });

  it("getPkMatch: null when the match does not exist", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.getPkMatch("user-1", "m1")).toBeNull();
  });

  it("getPkMatch: builds the detail with the opponent, self state and approved exercises", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches")) {
        return {
          rows: [
            {
              id: "m1",
              creator_id: "user-1",
              status: "active",
              result: JSON.stringify({ winnerId: "user-2" }),
              created_at: "2026-01-01T00:00:00.000Z",
              started_at: "2026-01-01T01:00:00.000Z",
              finished_at: null,
            },
          ],
        };
      }
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            participant({ ready_at: "2026-01-01T00:30:00.000Z", session_id: "s-self" }),
            participant({ user_id: "user-2", role: "opponent", user_name: null, user_email: "bo@example.com", user_gender: "female", gender: null }),
          ],
        };
      }
      if (sql.startsWith("SELECT pp.*")) {
        return {
          rows: [
            { id: "p1", match_id: "m1", exercise_id: "ex-1", proposed_by: "user-1", status: "approved", created_at: "t1", responded_at: null, name: "Squat", category: "legs", equipment: "barbell" },
            { id: "p2", match_id: "m1", exercise_id: "ex-2", proposed_by: "user-2", status: "pending", created_at: "t2", responded_at: null, name: "Row", category: "back", equipment: "cable" },
          ],
        };
      }
      return { rows: [] };
    });
    const out = await db.getPkMatch("user-1", "m1");
    expect(out).toMatchObject({
      id: "m1",
      creatorId: "user-1",
      status: "active",
      startedAt: "2026-01-01T01:00:00.000Z",
      winnerId: "user-2",
      opponent: { id: "user-2", name: "bo@example.com", email: "bo@example.com", gender: "female" },
      self: { status: "active", readyAt: "2026-01-01T00:30:00.000Z", sessionId: "s-self" },
    });
    expect(out?.exercises).toEqual([
      { id: "p1", exerciseId: "ex-1", name: "Squat", category: "legs", equipment: "barbell", proposedBy: "user-1" },
    ]);
    expect(out?.proposals).toHaveLength(2);
  });

  it("getPkMatch: null when the viewer is not a participant", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches")) {
        return { rows: [{ id: "m1", creator_id: "user-2", status: "active", result: null, created_at: "t", started_at: null, finished_at: null }] };
      }
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: [participant({ user_id: "user-2" }), participant({ user_id: "user-3" })] };
      return { rows: [] };
    });
    expect(await db.getPkMatch("user-1", "m1")).toBeNull();
  });
});

describe("db repository: PK ready and expiry", () => {
  const pkMatch = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "waiting",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipant = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "waiting",
    gender: "male",
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Ann",
    user_email: "ann@example.com",
    user_gender: "male",
    ...overrides,
  });

  // Routes each read to its rows. `batch` is recorded by the fake.
  const pkHandler = (match: Record<string, unknown>, participants: Record<string, unknown>[]) =>
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches")) return { rows: [match] };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: participants };
      return { rows: [] };
    });

  it("getPkMatch: a waiting match with both ready starts and moves its sessions", async () => {
    pkHandler(
      pkMatch(),
      [
        pkParticipant({ ready_at: "2026-01-01T00:10:00.000Z", session_id: "s-self" }),
        pkParticipant({ user_id: "user-2", role: "opponent", ready_at: "2026-01-01T00:20:00.000Z", session_id: "s-other" }),
      ],
    );
    const out = await db.getPkMatch("user-1", "m1");
    const start = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'active'"))!;
    expect(start.values[0]).toBe("2026-01-01T00:20:00.000Z");
    const sessions = fake.calls.filter((c) => c.sql.startsWith("UPDATE workout_sessions SET started_at"));
    expect(sessions.map((c) => c.values[1])).toEqual(["s-self", "s-other"]);
    expect(out).toMatchObject({ status: "active", startedAt: "2026-01-01T00:20:00.000Z" });
  });

  it("getPkMatch: a waiting match with only one side ready stays waiting", async () => {
    pkHandler(
      pkMatch(),
      [pkParticipant({ ready_at: new Date().toISOString() }), pkParticipant({ user_id: "user-2", role: "opponent" })],
    );
    const out = await db.getPkMatch("user-1", "m1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'active'"))).toBe(false);
    expect(out?.status).toBe("waiting");
  });

  it("getPkMatch: a waiting match past the ready timeout is cancelled", async () => {
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    pkHandler(
      pkMatch(),
      [pkParticipant({ ready_at: old }), pkParticipant({ user_id: "user-2", role: "opponent" })],
    );
    const out = await db.getPkMatch("user-1", "m1");
    const cancel = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'cancelled'"))!;
    expect(cancel.values[0]).toEqual(expect.any(String));
    expect(cancel.values[1]).toBe(JSON.stringify({ winnerId: null, reason: "start-timeout" }));
    expect(out).toMatchObject({ status: "cancelled", result: { reason: "start-timeout" } });
  });

  it("getPkMatch: a waiting match with recent ready is not cancelled", async () => {
    pkHandler(
      pkMatch(),
      [pkParticipant({ ready_at: new Date().toISOString() }), pkParticipant({ user_id: "user-2", role: "opponent" })],
    );
    const out = await db.getPkMatch("user-1", "m1");
    expect(out?.status).toBe("waiting");
    expect(fake.calls.some((c) => c.sql.includes("'cancelled'"))).toBe(false);
  });

  it("getPkMatch: a match with a bad ready date is not cancelled", async () => {
    pkHandler(
      pkMatch(),
      [pkParticipant({ ready_at: "not-a-date" }), pkParticipant({ user_id: "user-2", role: "opponent" })],
    );
    const out = await db.getPkMatch("user-1", "m1");
    expect(out?.status).toBe("waiting");
  });

  it("getPkMatch: a waiting match with no ready side is left alone", async () => {
    pkHandler(pkMatch(), [pkParticipant(), pkParticipant({ user_id: "user-2", role: "opponent" })]);
    const out = await db.getPkMatch("user-1", "m1");
    expect(out?.status).toBe("waiting");
  });
});

describe("db repository: weigh-ins and target weight", () => {
  const weighRow = (overrides: Record<string, unknown> = {}) => ({
    id: "w1",
    user_id: "user-1",
    weight: 80,
    unit: "kg",
    logged_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });

  it("listWeighIns: maps each row", async () => {
    setHandler(() => ({ rows: [weighRow()] }));
    const out = await db.listWeighIns("user-1");
    expect(lastCall().sql).toContain("FROM bodyweight_log WHERE user_id = ?");
    expect(out).toHaveLength(1);
  });

  it("logWeighIn: rejects a bad weight", async () => {
    await expect(db.logWeighIn("user-1", 0)).rejects.toThrow("weight must be a positive number");
    expect(fake.calls).toHaveLength(0);
  });

  it("logWeighIn: rejects a bad date", async () => {
    await expect(db.logWeighIn("user-1", 80, "kg", "not-a-date")).rejects.toThrow("logged_at must be a valid date");
    expect(fake.calls).toHaveLength(0);
  });

  it("logWeighIn: stores in lbs, syncs the bodyweight and returns the entry and user", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE id = ?")) return { rows: [weighRow({ unit: "lbs", weight: 180 })] };
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE user_id = ?")) return { rows: [weighRow()] };
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [{ id: "user-1", email: "a@example.com", name: "Ann" }] };
      return { rows: [] };
    });
    const out = await db.logWeighIn("user-1", 180, "lbs", "2026-01-01T00:00:00.000Z");
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO bodyweight_log"))).toBe(true);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE users SET bodyweight = ?"))).toBe(true);
    expect(out.entry).toMatchObject({ unit: "lbs" });
    expect(out.user).toMatchObject({ id: "user-1" });
  });

  it("logWeighIn: throws when the stored row cannot be read back", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.logWeighIn("user-1", 80)).rejects.toThrow("weigh-in was not stored");
  });

  it("deleteWeighIn: returns null when the entry is not the user's", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.deleteWeighIn("user-1", "w1")).toBeNull();
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE"))).toBe(false);
  });

  it("deleteWeighIn: deletes, syncs and returns the user", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE id = ? AND user_id")) return { rows: [weighRow()] };
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [{ id: "user-1" }] };
      return { rows: [] };
    });
    const out = await db.deleteWeighIn("user-1", "w1");
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM bodyweight_log"))).toBe(true);
    expect(out).toMatchObject({ user: { id: "user-1" } });
  });

  it("setTargetWeight: clears the target with null", async () => {
    setHandler(() => ({ rows: [{ id: "user-1" }] }));
    await db.setTargetWeight("user-1", null);
    expect(fake.calls[0].values).toEqual([null, "user-1"]);
  });

  it("setTargetWeight: rejects a bad target", async () => {
    await expect(db.setTargetWeight("user-1", -5)).rejects.toThrow("target weight must be a positive number");
  });
});

describe("db repository: realtime tickets, reports and token version", () => {
  it("canAccessRealtimeRoom: rejects a room that does not match the pattern", async () => {
    expect(await db.canAccessRealtimeRoom("user-1", "bogus room!")).toBe(false);
    expect(fake.calls).toHaveLength(0);
  });

  it("canAccessRealtimeRoom: a throw room is open to the owner", async () => {
    expect(await db.canAccessRealtimeRoom("user-1", "throw:user-1")).toBe(true);
  });

  it("canAccessRealtimeRoom: a throw room is open to an accepted friend only", async () => {
    setHandler(() => ({ rows: [{ user_id: "user-2" }] }));
    expect(await db.canAccessRealtimeRoom("user-1", "throw:user-2")).toBe(true);
    setHandler(() => ({ rows: [] }));
    expect(await db.canAccessRealtimeRoom("user-1", "throw:user-3")).toBe(false);
  });

  it("canAccessRealtimeRoom: a pk-user room is open only to that user", async () => {
    expect(await db.canAccessRealtimeRoom("user-1", "pk-user:user-1")).toBe(true);
    expect(await db.canAccessRealtimeRoom("user-1", "pk-user:user-2")).toBe(false);
  });

  it("canAccessRealtimeRoom: a pk room needs a participant row", async () => {
    setHandler(() => ({ rows: [{ user_id: "user-1" }] }));
    expect(await db.canAccessRealtimeRoom("user-1", "pk:m1")).toBe(true);
    setHandler(() => ({ rows: [] }));
    expect(await db.canAccessRealtimeRoom("user-1", "pk:m1")).toBe(false);
  });

  it("createRealtimeTicket: rejects a bad room", async () => {
    await expect(db.createRealtimeTicket("user-1", "bogus room!")).rejects.toThrow("Invalid room");
  });

  it("createRealtimeTicket: rejects a room the user cannot join", async () => {
    await expect(db.createRealtimeTicket("user-1", "pk-user:user-2")).rejects.toThrow("You cannot join that room");
  });

  it("createRealtimeTicket: stores a ticket for an allowed room", async () => {
    const out = await db.createRealtimeTicket("user-1", "pk-user:user-1");
    expect(out.ticket).toMatch(/^rt-/);
    expect(out.room).toBe("pk-user:user-1");
    expect(Date.parse(out.expiresAt)).toBeGreaterThan(Date.now());
    expect(lastCall().sql).toContain("INSERT INTO realtime_tickets");
    expect(lastCall().values[1]).toBe(out.ticket);
  });

  it("consumeRealtimeTicket: false for a missing ticket or bad room", async () => {
    expect(await db.consumeRealtimeTicket("", "pk:m1")).toBe(false);
    expect(await db.consumeRealtimeTicket("rt-1", "bogus room!")).toBe(false);
    expect(fake.calls).toHaveLength(0);
  });

  it("consumeRealtimeTicket: true when the ticket is claimed, false when not", async () => {
    setHandler(() => ({ changes: 1 }));
    expect(await db.consumeRealtimeTicket("rt-1", "pk:m1")).toBe(true);
    setHandler(() => ({ changes: 0 }));
    expect(await db.consumeRealtimeTicket("rt-1", "pk:m1")).toBe(false);
  });

  it("consumeRealtimeTicket: uses the database passed in", async () => {
    const other = {
      prepare: () => ({
        bind() {
          return this;
        },
        run: async () => ({ meta: { changes: 1 } }),
      }),
    };
    expect(await db.consumeRealtimeTicket("rt-1", "pk:m1", other as never)).toBe(true);
    expect(fake.calls).toHaveLength(0);
  });

  it("hasMonthlyReport: reports whether a row exists", async () => {
    setHandler(() => ({ rows: [{ user_id: "user-1" }] }));
    expect(await db.hasMonthlyReport("user-1", "2026-01")).toBe(true);
    setHandler(() => ({ rows: [] }));
    expect(await db.hasMonthlyReport("user-1", "2026-01")).toBe(false);
  });

  it("markMonthlyReportSent: inserts the ledger row", async () => {
    setHandler(() => ({ changes: 1 }));
    await db.markMonthlyReportSent("user-1", "2026-01");
    expect(lastCall().sql).toContain("INSERT INTO monthly_report_log");
    expect(lastCall().values[0]).toBe("user-1");
    expect(lastCall().values[1]).toBe("2026-01");
  });

  it("listReportUsers: returns the rows or an empty list", async () => {
    setHandler(() => ({ rows: [{ id: "user-1", email: "a@example.com", name: "Ann", language: "en", theme: "dark" }] }));
    expect(await db.listReportUsers()).toHaveLength(1);
    setHandler(() => ({ rows: undefined }));
    expect(await db.listReportUsers()).toEqual([]);
  });

  it("getUserTokenVersion: returns the version, 0 when unset, or null for no user", async () => {
    setHandler(() => ({ rows: [{ token_version: 4 }] }));
    expect(await db.getUserTokenVersion("user-1")).toBe(4);
    setHandler(() => ({ rows: [{ token_version: null }] }));
    expect(await db.getUserTokenVersion("user-1")).toBe(0);
    setHandler(() => ({ rows: [] }));
    expect(await db.getUserTokenVersion("user-1")).toBeNull();
  });

  it("revokeUserTokens: true when a user row changed", async () => {
    setHandler(() => ({ changes: 1 }));
    expect(await db.revokeUserTokens("user-1")).toBe(true);
    expect(lastCall().sql).toContain("token_version = token_version + 1");
    setHandler(() => ({ changes: 0 }));
    expect(await db.revokeUserTokens("user-9")).toBe(false);
  });
});

describe("db repository: points, awards, list reads and account delete", () => {
  // Test sets only need the fields the award code reads.
  const asSets = (rows: Record<string, unknown>[]) => rows as unknown as Parameters<typeof db.awardSessionPoints>[2];
  const account = (overrides: Record<string, unknown> = {}) => ({
    user_id: "user-1",
    balance: 10,
    last_session_on: null,
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });

  it("getPointAccount: returns the existing account", async () => {
    setHandler(() => ({ rows: [account({ balance: 7 })] }));
    expect(await db.getPointAccount("user-1")).toMatchObject({ balance: 7 });
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO point_accounts"))).toBe(false);
  });

  it("getPointAccount: creates a missing account and reads it back", async () => {
    let reads = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) {
        reads += 1;
        return { rows: reads === 1 ? [] : [account()] };
      }
      return { changes: 1 };
    });
    expect(await db.getPointAccount("user-1")).toMatchObject({ user_id: "user-1" });
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO point_accounts"))).toBe(true);
  });

  it("getPointAccount: throws when the account cannot be created", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.getPointAccount("user-1")).rejects.toThrow("point account could not be created");
  });

  it("listThrowItems: fills missing types with 0 and ignores unknown types", async () => {
    setHandler(() => ({ rows: [{ type: "egg", count: 3 }, { type: "bogus", count: 9 }, { type: "rose", count: null }] }));
    const items = await db.listThrowItems("user-1");
    expect(items.egg).toBe(3);
    expect(items.rose).toBe(0);
    expect(items.tomato).toBe(0);
    expect(Object.keys(items)).not.toContain("bogus");
  });

  it("previousBestByExercise: keeps the best estimate per exercise and skips bad rows", async () => {
    setHandler(() => ({
      rows: [
        { exercise_id: "ex-1", reps: 5, weight: 100, weight_unit: "kg" },
        { exercise_id: "ex-1", reps: 1, weight: 120, weight_unit: "kg" },
        { exercise_id: "ex-1", reps: 0, weight: 100, weight_unit: "kg" },
        { exercise_id: "ex-2", reps: 5, weight: 0, weight_unit: "kg" },
        { exercise_id: "ex-3", reps: 0, weight: 50, weight_unit: "kg" },
      ],
    }));
    const best = await db.previousBestByExercise("user-1", "s-now");
    expect(best.get("ex-1")).toBe(120);
    expect(best.has("ex-2")).toBe(false);
    expect(best.has("ex-3")).toBe(false);
    expect(lastCall().values).toEqual(["user-1", "s-now"]);
  });

  it("awardSessionPoints: no award when not the first today and no record", async () => {
    setHandler(() => ({ rows: [account({ last_session_on: new Date().toISOString().slice(0, 10) })] }));
    const out = await db.awardSessionPoints("user-1", "s-now", []);
    expect(out).toEqual({ earned: 0, records: 0, balance: 10 });
    expect(fake.calls).toHaveLength(2);
  });

  it("awardSessionPoints: first session of the day with a record earns both", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) return { rows: [account({ balance: 10, last_session_on: "2000-01-01" })] };
      if (sql.startsWith("SELECT s.exercise_id")) return { rows: [{ exercise_id: "ex-1", reps: 1, weight: 100, weight_unit: "kg" }] };
      return { changes: 1 };
    });
    const out = await db.awardSessionPoints("user-1", "s-now", asSets([
      { exercise_id: "ex-1", reps: 1, weight: 110, weight_unit: "kg" },
      { exercise_id: "", reps: 1, weight: 500, weight_unit: "kg" },
      { exercise_id: "ex-2", reps: 1, weight: 0, weight_unit: "kg" },
    ]));
    expect(out.records).toBe(1);
    expect(out.earned).toBeGreaterThan(0);
    expect(out.balance).toBe(10 + out.earned);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE point_accounts SET balance = ?, last_session_on"))).toBe(true);
    expect(fake.calls.filter((c) => c.sql.startsWith("INSERT INTO point_events"))).toHaveLength(2);
  });

  it("awardSessionPoints: a record alone, not the first today, writes only the record", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) return { rows: [account({ last_session_on: new Date().toISOString().slice(0, 10) })] };
      if (sql.startsWith("SELECT s.exercise_id")) return { rows: [{ exercise_id: "ex-1", reps: 1, weight: 100, weight_unit: "kg" }] };
      return { changes: 1 };
    });
    const out = await db.awardSessionPoints("user-1", "s-now", asSets([{ exercise_id: "ex-1", reps: 1, weight: 110, weight_unit: "kg" }]));
    expect(out.records).toBe(1);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE point_accounts SET balance = ?, updated_at"))).toBe(true);
    expect(fake.calls.filter((c) => c.sql.startsWith("INSERT INTO point_events"))).toHaveLength(1);
  });

  it("listWorkoutLists: returns the lists that still exist", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND deleted_at IS NULL AND is_pk = 0")) {
        return { rows: [{ id: "l1", name: "Push", user_id: "user-1", created_at: "2026-01-01T00:00:00.000Z" }, { id: "gone" }] };
      }
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ?")) {
        const id = lastCall().values[0];
        return id === "gone" ? { rows: [] } : { rows: [{ id: "l1", name: "Push", user_id: "user-1", created_at: "2026-01-01T00:00:00.000Z" }] };
      }
      return { rows: [] };
    });
    const out = await db.listWorkoutLists("user-1");
    expect(out.map((l) => l.id)).toEqual(["l1"]);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_lists SET is_pk = 1"))).toBe(true);
  });

  it("getWorkoutList: null when the list is missing", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.getWorkoutList("user-1", "nope")).toBeNull();
  });

  it("deleteUser: removes child rows, then the user, and reports whether the user row went", async () => {
    setHandler(() => ({ changes: 1 }));
    expect(await db.deleteUser("user-1")).toBe(true);
    expect(lastCall().sql).toBe("DELETE FROM users WHERE id = ?");
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM workout_session_sets"))).toBe(true);
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM realtime_tickets"))).toBe(true);
    setHandler(() => ({ changes: 0 }));
    expect(await db.deleteUser("user-9")).toBe(false);
  });
});

describe("db repository: PK match list", () => {
  const pkMatch = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "waiting",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipant = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "waiting",
    gender: "male",
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Ann",
    user_email: "ann@example.com",
    user_gender: "male",
    ...overrides,
  });

  // Routes the list's reads. The first query returns the match ids.
  const listHandler = (matches: Record<string, unknown>[], participants: Record<string, unknown>[], proposals: Record<string, unknown>[] = []) =>
    setHandler((sql) => {
      if (sql.startsWith("SELECT m.id")) return { rows: matches.map((m) => ({ id: m.id })) };
      if (sql.startsWith("SELECT * FROM pk_matches")) return { rows: matches };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: participants };
      if (sql.startsWith("SELECT pp.*")) return { rows: proposals };
      return { rows: [] };
    });

  it("listPkMatches: no matches returns an empty list", async () => {
    listHandler([], []);
    expect(await db.listPkMatches("user-1")).toEqual([]);
  });

  it("listPkMatches: a match id with no row is skipped", async () => {
    setHandler((sql) => (sql.startsWith("SELECT m.id") ? { rows: [{ id: "gone" }] } : { rows: [] }));
    expect(await db.listPkMatches("user-1")).toEqual([]);
  });

  it("listPkMatches: promotes a ready waiting match and attaches its proposals", async () => {
    listHandler(
      [pkMatch()],
      [
        pkParticipant({ ready_at: "2026-01-01T00:10:00.000Z", session_id: "s-self" }),
        pkParticipant({ user_id: "user-2", role: "opponent", ready_at: "2026-01-01T00:20:00.000Z", session_id: "s-other" }),
      ],
      [{ id: "p1", match_id: "m1", exercise_id: "ex-1", proposed_by: "user-1", status: "accepted", name: "Squat", category: "legs", equipment: "barbell", created_at: "2026-01-01T00:00:00.000Z", instruction_steps: "{}" }],
    );
    const out = await db.listPkMatches("user-1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'active'"))).toBe(true);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "m1", status: "active", startedAt: "2026-01-01T00:20:00.000Z" });
    expect(out[0].proposals).toHaveLength(1);
  });

  it("listPkMatches: cancels a waiting match past the ready timeout", async () => {
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    listHandler(
      [pkMatch()],
      [pkParticipant({ ready_at: old }), pkParticipant({ user_id: "user-2", role: "opponent" })],
    );
    const out = await db.listPkMatches("user-1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'cancelled'"))).toBe(true);
    expect(out[0]).toMatchObject({ status: "cancelled", result: { reason: "start-timeout" } });
  });
});

describe("db repository: PK respond, cancel and propose", () => {
  const pkMatch = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "inviting",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipant = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "inviting",
    gender: "male",
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Ann",
    user_email: "ann@example.com",
    user_gender: "male",
    ...overrides,
  });

  // Participants for a match between user-1 (creator) and user-2 (invited).
  const twoPlayers = (status = "inviting") => [
    pkParticipant({ status }),
    pkParticipant({ user_id: "user-2", role: "opponent", status: "invited", user_name: "Bo", user_email: "bo@example.com" }),
  ];

  const pkHandler = (match: Record<string, unknown>, participants: Record<string, unknown>[], extra?: (sql: string) => { rows?: unknown[]; changes?: number } | undefined) =>
    setHandler((sql) => {
      const special = extra?.(sql);
      if (special) return special;
      if (sql.startsWith("SELECT * FROM pk_matches")) return { rows: [match] };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: participants };
      return { rows: [] };
    });

  it("respondPkMatch: only the invited friend can answer", async () => {
    pkHandler(pkMatch(), twoPlayers());
    await expect(db.respondPkMatch("user-1", "m1", true)).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("respondPkMatch: refuses an invitation that is no longer open", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"));
    await expect(db.respondPkMatch("user-2", "m1", true)).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("respondPkMatch: accepting moves the match and participants to planning", async () => {
    pkHandler(pkMatch(), twoPlayers());
    const out = await db.respondPkMatch("user-2", "m1", true);
    const sqls = fake.calls.map((c) => c.sql);
    expect(sqls).toContain("UPDATE pk_matches SET status = 'planning' WHERE id = ?");
    expect(sqls).toContain("UPDATE pk_participants SET status = 'planning' WHERE match_id = ?");
    expect(out).toMatchObject({ deleted: false, otherId: "user-1" });
  });

  it("respondPkMatch: declining deletes the invitation", async () => {
    pkHandler(pkMatch(), twoPlayers());
    const out = await db.respondPkMatch("user-2", "m1", false);
    expect(fake.calls.some((c) => c.sql === "DELETE FROM pk_matches WHERE id = ?")).toBe(true);
    expect(out).toEqual({ match: null, deleted: true, otherId: "user-1" });
  });

  it("cancelPkMatch: a waiting match is cancelled by either player", async () => {
    const waiting = pkMatch({ status: "waiting" });
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches")) return { rows: [waiting] };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: twoPlayers("waiting") };
      return { rows: [] };
    });
    const out = await db.cancelPkMatch("user-2", "m1");
    const cancel = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'cancelled'"))!;
    expect(cancel.values[1]).toBe(JSON.stringify({ winnerId: null, reason: "cancelled" }));
    expect(out).toMatchObject({ deleted: false, otherId: "user-1" });
  });

  it("cancelPkMatch: only the creator can withdraw an open invitation", async () => {
    pkHandler(pkMatch(), twoPlayers());
    await expect(db.cancelPkMatch("user-2", "m1")).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("cancelPkMatch: refuses a match that is past the invitation step", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"));
    await expect(db.cancelPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("cancelPkMatch: the creator can withdraw an open invitation and it is deleted", async () => {
    pkHandler(pkMatch(), twoPlayers());
    const out = await db.cancelPkMatch("user-1", "m1");
    expect(fake.calls.some((c) => c.sql === "DELETE FROM pk_matches WHERE id = ?")).toBe(true);
    expect(out).toEqual({ match: null, deleted: true, otherId: "user-2" });
  });

  it("proposePkExercise: refuses unless the match is planning", async () => {
    pkHandler(pkMatch({ status: "inviting" }), twoPlayers());
    await expect(db.proposePkExercise("user-1", "m1", "ex-1")).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("proposePkExercise: requires an exercise id", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"));
    await expect(db.proposePkExercise("user-1", "m1", "")).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
    await expect(db.proposePkExercise("user-1", "m1", 42)).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
  });

  it("proposePkExercise: rejects an exercise the user cannot see", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) =>
      sql.startsWith("SELECT id FROM exercises") ? { rows: [] } : undefined,
    );
    await expect(db.proposePkExercise("user-1", "m1", "ex-9")).rejects.toMatchObject({ code: "PK_NOT_FOUND" });
  });

  it("proposePkExercise: refuses an exercise already proposed", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) => {
      if (sql.startsWith("SELECT id FROM exercises")) return { rows: [{ id: "ex-1" }] };
      if (sql.startsWith("SELECT id FROM pk_exercise_proposals")) return { rows: [{ id: "p1" }] };
      return undefined;
    });
    await expect(db.proposePkExercise("user-1", "m1", "ex-1")).rejects.toMatchObject({ code: "PK_CONFLICT" });
  });

  it("proposePkExercise: inserts a pending proposal and returns the match", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) => {
      if (sql.startsWith("SELECT id FROM exercises")) return { rows: [{ id: "ex-1" }] };
      return undefined;
    });
    await db.proposePkExercise("user-1", "m1", "ex-1");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO pk_exercise_proposals"))!;
    expect(insert.values[1]).toBe("m1");
    expect(insert.values[2]).toBe("ex-1");
    expect(insert.values[3]).toBe("user-1");
  });

  it("respondPkExercise: refuses unless the match is planning", async () => {
    pkHandler(pkMatch({ status: "inviting" }), twoPlayers());
    await expect(db.respondPkExercise("user-2", "m1", "p1", true)).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("respondPkExercise: a missing proposal is not found", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"));
    await expect(db.respondPkExercise("user-2", "m1", "p9", true)).rejects.toMatchObject({ code: "PK_NOT_FOUND" });
  });

  it("respondPkExercise: the proposer cannot approve their own exercise", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) =>
      sql.startsWith("SELECT * FROM pk_exercise_proposals")
        ? { rows: [{ id: "p1", match_id: "m1", proposed_by: "user-1", status: "pending" }] }
        : undefined,
    );
    await expect(db.respondPkExercise("user-1", "m1", "p1", true)).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("respondPkExercise: an answered proposal cannot be answered again", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) =>
      sql.startsWith("SELECT * FROM pk_exercise_proposals")
        ? { rows: [{ id: "p1", match_id: "m1", proposed_by: "user-1", status: "approved" }] }
        : undefined,
    );
    await expect(db.respondPkExercise("user-2", "m1", "p1", false)).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("respondPkExercise: approving records the answer and returns the match", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers("planning"), (sql) =>
      sql.startsWith("SELECT * FROM pk_exercise_proposals")
        ? { rows: [{ id: "p1", match_id: "m1", proposed_by: "user-1", status: "pending" }] }
        : undefined,
    );
    await db.respondPkExercise("user-2", "m1", "p1", true);
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_exercise_proposals SET status"))!;
    expect(update.values[0]).toBe("approved");
    expect(update.values[2]).toBe("p1");
  });
});

describe("db repository: PK ready and finish", () => {
  const OWNED_SESSION = "SELECT s.* FROM workout_sessions s";
  // Answers the list and session reads that createPkSession and readyPkMatch make.
  const listAndSessionRows = (sql: string) => {
    // The name check finds nothing, so the list is new. The id read-back returns it.
    if (sql.includes("LOWER(name)")) return { rows: [] };
    if (sql.startsWith("SELECT * FROM workout_lists")) {
      return { rows: [{ id: "list-1", name: "PK with Bo", user_id: "user-1", created_at: "2026-01-01", is_pk: 1 }] };
    }
    if (sql.startsWith(OWNED_SESSION)) return { rows: [sessionRow()] };
    return undefined;
  };
  const pkMatch = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "planning",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipant = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "planning",
    gender: "male",
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Ann",
    user_email: "ann@example.com",
    user_gender: "male",
    ...overrides,
  });

  const twoPlayers = (self: Record<string, unknown> = {}, other: Record<string, unknown> = {}) => [
    pkParticipant(self),
    pkParticipant({ user_id: "user-2", role: "opponent", user_name: "Bo", user_email: "bo@example.com", ...other }),
  ];

  const sessionRow = (overrides: Record<string, unknown> = {}) => ({
    id: "s1",
    list_id: "list-1",
    list_name: "PK with Bo",
    started_at: null,
    completed_at: null,
    bodyweight: 80,
    bodyweight_unit: "kg",
    ...overrides,
  });

  // Routes the PK reads. `extra` can override any query first.
  const pkHandler = (
    match: Record<string, unknown>,
    participants: Record<string, unknown>[],
    extra?: (sql: string, values: unknown[]) => { rows?: unknown[]; changes?: number } | undefined,
  ) =>
    setHandler((sql, values) => {
      const special = extra?.(sql, values);
      if (special) return special;
      if (sql.startsWith("SELECT * FROM pk_matches")) return { rows: [match] };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: participants };
      return { rows: [] };
    });

  it("readyPkMatch: refuses a match that is not in the planning phase", async () => {
    pkHandler(pkMatch({ status: "inviting" }), twoPlayers());
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("readyPkMatch: needs at least one approved exercise", async () => {
    pkHandler(pkMatch(), twoPlayers(), (sql) =>
      sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals") ? { rows: [] } : undefined,
    );
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });
  });

  it("readyPkMatch: refuses to create a session once the match is active", async () => {
    pkHandler(pkMatch({ status: "active" }), twoPlayers({ ready_at: null }));
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("readyPkMatch: returns the existing session when this side is already ready", async () => {
    pkHandler(
      pkMatch({ status: "waiting" }),
      twoPlayers({ ready_at: "2026-01-01T00:10:00.000Z", session_id: "s1" }),
      (sql) => {
        if (sql.startsWith(OWNED_SESSION)) return { rows: [sessionRow()] };
        if (sql.startsWith("SELECT * FROM workout_lists") || sql.includes("FROM workout_lists")) {
          return { rows: [{ id: "list-1", name: "PK with Bo", user_id: "user-1", created_at: "2026-01-01" }] };
        }
        return undefined;
      },
    );
    const out = await db.readyPkMatch("user-1", "m1");
    expect(out.session).toMatchObject({ id: "s1" });
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_participants SET status = ?, ready_at"))).toBe(false);
  });

  it("readyPkMatch: first ready side creates a session and waits", async () => {
    pkHandler(
      pkMatch(),
      twoPlayers(),
      (sql) => {
        if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { rows: [{ exercise_id: "ex-1" }] };
        return listAndSessionRows(sql);
      },
    );
    await db.readyPkMatch("user-1", "m1");
    const ready = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_participants SET status = ?, ready_at"))!;
    expect(ready.values[0]).toBe("ready");
    expect(fake.calls.some((c) => c.sql === "UPDATE pk_matches SET status = 'waiting' WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql.includes("'active'"))).toBe(false);
  });

  it("readyPkMatch: second ready side starts the match and both sessions", async () => {
    pkHandler(
      pkMatch({ status: "waiting" }),
      twoPlayers({ ready_at: null }, { ready_at: "2026-01-01T00:05:00.000Z", session_id: "s-other" }),
      (sql) => {
        if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { rows: [{ exercise_id: "ex-1" }] };
        return listAndSessionRows(sql);
      },
    );
    await db.readyPkMatch("user-1", "m1");
    expect(fake.calls.some((c) => c.sql === "UPDATE pk_matches SET status = 'active', started_at = ? WHERE id = ?")).toBe(true);
    const starts = fake.calls.filter((c) => c.sql === "UPDATE workout_sessions SET started_at = ? WHERE id = ?");
    expect(starts.map((c) => c.values[1])).toEqual(["s1", "s-other"]);
  });

  it("finishPkMatch: refuses a match that is not active", async () => {
    pkHandler(pkMatch({ status: "planning" }), twoPlayers({ session_id: "s1" }));
    await expect(db.finishPkMatch("user-1", "m1", "s1")).rejects.toMatchObject({ code: "PK_INVALID_STATE" });
  });

  it("finishPkMatch: the session must belong to this side of the match", async () => {
    pkHandler(pkMatch({ status: "active" }), twoPlayers({ session_id: "s1" }));
    await expect(db.finishPkMatch("user-1", "m1", "")).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
    await expect(db.finishPkMatch("user-1", "m1", "s-other")).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("finishPkMatch: a session not owned by the user is forbidden", async () => {
    pkHandler(pkMatch({ status: "active" }), twoPlayers({ session_id: "s1" }), (sql) =>
      sql.startsWith(OWNED_SESSION) ? { rows: [] } : undefined,
    );
    await expect(db.finishPkMatch("user-1", "m1", "s1")).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("finishPkMatch: returns early when this side already finished", async () => {
    pkHandler(
      pkMatch({ status: "finished", result: { winnerId: null } }),
      twoPlayers({ session_id: "s1", finished_at: "2026-01-01T11:00:00.000Z" }),
    );
    await db.finishPkMatch("user-1", "m1", "s1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_participants SET status = 'finished', finished_at"))).toBe(false);
  });

  it("finishPkMatch: marks this side finished and waits for the other side", async () => {
    pkHandler(
      pkMatch({ status: "active" }),
      twoPlayers({ session_id: "s1" }, { session_id: "s2" }),
      (sql) => {
        if (sql.startsWith(OWNED_SESSION)) return { rows: [sessionRow({ completed_at: "2026-01-01T11:00:00.000Z" })] };
        return undefined;
      },
    );
    await db.finishPkMatch("user-1", "m1", "s1");
    const mark = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_participants SET status = 'finished', finished_at"))!;
    expect(mark.values[0]).toBe("2026-01-01T11:00:00.000Z");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'finished'"))).toBe(false);
  });

  it("finishPkMatch: completes the session when it is still open", async () => {
    pkHandler(pkMatch({ status: "active" }), twoPlayers({ session_id: "s1" }), (sql) => {
      if (sql.startsWith(OWNED_SESSION)) return { rows: [sessionRow()] };
      if (sql === "SELECT * FROM workout_sessions WHERE id = ?") return { rows: [sessionRow({ completed_at: null })] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) {
        return { rows: [{ id: "set-1", session_id: "s1", exercise_id: "ex-1", set_number: 1, reps: 8, weight: 50, weight_unit: "kg", rir: 2, effort_scale: "rir" }] };
      }
      return undefined;
    });
    await db.finishPkMatch("user-1", "m1", "s1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_sessions SET completed_at"))).toBe(true);
  });

  it("finishPkMatch: when both sides finished, scores and closes the match", async () => {
    pkHandler(
      pkMatch({ status: "active" }),
      twoPlayers(
        { session_id: "s1", finished_at: null, status: "active" },
        { session_id: "s2", finished_at: "2026-01-01T11:00:00.000Z", status: "finished" },
      ),
      (sql) => {
        if (sql.startsWith(OWNED_SESSION)) return { rows: [sessionRow({ completed_at: "2026-01-01T11:00:00.000Z" })] };
        if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { rows: [{ exercise_id: "ex-1" }, { exercise_id: "ex-1" }] };
        if (sql.startsWith("SELECT id, name, category, equipment FROM exercises")) return { rows: [] };
        return undefined;
      },
    );
    await db.finishPkMatch("user-1", "m1", "s1");
    const close = fake.calls.find((c) => c.sql.startsWith("UPDATE pk_matches SET status = 'finished', finished_at"))!;
    expect(close.values[2]).toBe("m1");
    expect(typeof close.values[1]).toBe("string");
    const exerciseQuery = fake.calls.find((c) => c.sql.startsWith("SELECT id, name, category, equipment FROM exercises"))!;
    expect(exerciseQuery.values).toEqual(["ex-1"]);
  });
});

describe("db repository: workout sessions", () => {
  const sessionRow = (overrides: Record<string, unknown> = {}) => ({
    id: "s1",
    list_id: "list-1",
    list_name: "Push",
    started_at: "2026-01-01T10:00:00.000Z",
    completed_at: null,
    bodyweight: 80,
    bodyweight_unit: "kg",
    ...overrides,
  });

  const setRow = (overrides: Record<string, unknown> = {}) => ({
    id: "set-1",
    session_id: "s1",
    exercise_id: "ex-1",
    set_number: 1,
    reps: 8,
    weight: 50,
    weight_unit: "kg",
    rir: 2,
    effort_scale: "rir",
    ...overrides,
  });

  const OWNED_PREFIX = "SELECT s.* FROM workout_sessions s";

  it("createSession: null when the list is not owned", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.createSession("user-1", "list-1")).toBeNull();
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO workout_sessions"))).toBe(false);
  });

  it("createSession: stores the list name and the user's bodyweight", async () => {
    setHandler((sql) => {
      if (sql.includes("FROM workout_lists")) return { rows: [{ id: "list-1", name: "Push", user_id: "user-1" }] };
      if (sql.startsWith("SELECT bodyweight")) return { rows: [{ bodyweight: 80, bodyweight_unit: null }] };
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      return { rows: [] };
    });
    const out = await db.createSession("user-1", "list-1");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO workout_sessions"))!;
    expect(insert.values[1]).toBe("list-1");
    expect(insert.values[2]).toBe("Push");
    expect(insert.values[4]).toBe(80);
    expect(insert.values[5]).toBe("kg");
    expect(out).toMatchObject({ id: "s1", listName: "Push" });
  });

  it("updateSessionBodyweight: null for a missing session, rejects a zero weight", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.updateSessionBodyweight("user-1", "s1", 80)).toBeNull();

    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow()] } : { rows: [] }));
    await expect(db.updateSessionBodyweight("user-1", "s1", 0)).rejects.toThrow("bodyweight must be positive");
  });

  it("updateSessionBodyweight: saves a valid weight and treats an unknown unit as kg", async () => {
    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_sessions")) return { rows: [sessionRow()] };
      return { rows: [] };
    });
    await db.updateSessionBodyweight("user-1", "s1", "79.5", "stones");
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_sessions SET bodyweight"))!;
    expect(update.values).toEqual([79.5, "kg", "s1"]);
  });

  it("getSession and getOwnedSession: return the session with its sets", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_sessions")) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) return { rows: [setRow()] };
      return { rows: [] };
    });
    const byId = await db.getSession("s1");
    expect(byId?.sets).toHaveLength(1);
    expect(byId?.sets[0]).toMatchObject({ id: "set-1", reps: 8, weight: 50 });

    setHandler(() => ({ rows: [] }));
    expect(await db.getSession("missing")).toBeNull();
    expect(await db.getOwnedSession("user-2", "s1")).toBeNull();
  });

  it("listAllSessionsForUser and listSessionsForList: group sets by session", async () => {
    setHandler((sql) => {
      if (sql.includes("JOIN workout_lists")) return { rows: [sessionRow(), sessionRow({ id: "s2" })] };
      if (sql.includes("FROM workout_lists")) return { rows: [{ id: "list-1", name: "Push" }] };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE list_id")) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) {
        return { rows: [setRow(), setRow({ id: "set-2", session_id: "s2" })] };
      }
      return { rows: [] };
    });
    const all = await db.listAllSessionsForUser("user-1");
    expect(all.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(all[0].sets.map((s) => s.id)).toEqual(["set-1"]);
    expect(all[1].sets.map((s) => s.id)).toEqual(["set-2"]);

    const forList = await db.listSessionsForList("user-1", "list-1");
    expect(forList?.map((s) => s.id)).toEqual(["s1"]);
  });

  it("listSessionsForList: null when the list is not owned", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.listSessionsForList("user-1", "list-9")).toBeNull();
  });

  it("logSet: refuses a missing or completed session, otherwise inserts the set", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.logSet("user-1", "s1", "ex-1", 1, 8, 50, "kg", 2, "rir")).toBeNull();

    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow({ completed_at: "2026-01-01" })] } : { rows: [] }));
    expect(await db.logSet("user-1", "s1", "ex-1", 1, 8, 50, "kg", 2, "rir")).toBeNull();
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO workout_session_sets"))).toBe(false);

    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow()] } : { rows: [] }));
    await db.logSet("user-1", "s1", "ex-1", 1, null, undefined, null, 2, "off");
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO workout_session_sets"))!;
    expect(insert.values[1]).toBe("s1");
    expect(insert.values[4]).toBeNull();
    expect(insert.values[6]).toBe("kg");
    expect(insert.values[8]).toBe("rir");
  });

  it("deleteSet and updateSet: refuse a completed session", async () => {
    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow({ completed_at: "2026-01-01" })] } : { rows: [] }));
    expect(await db.deleteSet("user-1", "s1", "set-1")).toBeNull();
    expect(await db.updateSet("user-1", "s1", "set-1", 8, 50, "kg", 2, "rir")).toBeNull();
  });

  it("deleteSet: removes the set from an open session", async () => {
    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow()] } : { rows: [] }));
    await db.deleteSet("user-1", "s1", "set-1");
    const del = fake.calls.find((c) => c.sql.startsWith("DELETE FROM workout_session_sets WHERE id"))!;
    expect(del.values).toEqual(["set-1", "s1"]);
  });

  it("updateSet: keeps the rating when rir is not sent", async () => {
    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow()] } : { rows: [] }));
    await db.updateSet("user-1", "s1", "set-1", 10, 55, null, undefined, undefined);
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_session_sets"))!;
    expect(update.sql).not.toContain("rir = ?");
    expect(update.sql).not.toContain("effort_scale = ?");
    expect(update.values).toEqual([10, 55, "kg", "set-1", "s1"]);
  });

  it("updateSet: sets rir and effort scale when they are sent", async () => {
    setHandler((sql) => (sql.startsWith(OWNED_PREFIX) ? { rows: [sessionRow()] } : { rows: [] }));
    await db.updateSet("user-1", "s1", "set-1", 10, 55, "lbs", 3, "off");
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_session_sets"))!;
    expect(update.sql).toContain("rir = ?");
    expect(update.sql).toContain("effort_scale = ?");
    expect(update.values).toEqual([10, 55, "lbs", 3, "rir", "set-1", "s1"]);
  });

  it("completeSession: returns the session as-is when already completed", async () => {
    const done = sessionRow({ completed_at: "2026-01-01" });
    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX) || sql.startsWith("SELECT * FROM workout_sessions WHERE id")) return { rows: [done] };
      return { rows: [] };
    });
    const out = await db.completeSession("user-1", "s1");
    expect(out).toMatchObject({ id: "s1", completedAt: "2026-01-01" });
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_sessions SET completed_at"))).toBe(false);
  });

  it("completeSession: rejects a set with weight but no reps (INCOMPLETE_SETS)", async () => {
    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_sessions")) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) {
        return { rows: [setRow({ id: "bad", reps: null, weight: 40 })] };
      }
      return { rows: [] };
    });
    await expect(db.completeSession("user-1", "s1")).rejects.toMatchObject({
      code: "INCOMPLETE_SETS",
      incompleteIds: ["bad"],
      incompleteCount: 1,
    });
  });

  it("completeSession: rejects a session with no set that has reps (EMPTY_SESSION)", async () => {
    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_sessions")) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) {
        return { rows: [setRow({ id: "blank", reps: null, weight: null })] };
      }
      return { rows: [] };
    });
    await expect(db.completeSession("user-1", "s1")).rejects.toMatchObject({ code: "EMPTY_SESSION" });
  });

  it("completeSession: removes blank sets, marks the session done, and awards points", async () => {
    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id")) return { rows: [sessionRow({ completed_at: "2026-01-01" })] };
      if (sql.startsWith("SELECT * FROM workout_session_sets")) {
        return { rows: [setRow(), setRow({ id: "blank", set_number: 2, reps: null, weight: null })] };
      }
      if (sql.startsWith("DELETE FROM workout_session_sets")) return { changes: 1 };
      return { rows: [] };
    });
    const out = await db.completeSession("user-1", "s1");
    const del = fake.calls.find((c) => c.sql.startsWith("DELETE FROM workout_session_sets WHERE session_id"))!;
    expect(del.values).toEqual(["s1", "blank"]);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_sessions SET completed_at"))).toBe(true);
    expect(out?.removedEmptySets).toBe(1);
  });

  it("deleteSession: false when not owned, otherwise deletes sets then the session", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.deleteSession("user-1", "s1")).toBe(false);

    setHandler((sql) => {
      if (sql.startsWith(OWNED_PREFIX)) return { rows: [sessionRow()] };
      if (sql.startsWith("DELETE FROM workout_sessions")) return { changes: 1 };
      return { rows: [] };
    });
    expect(await db.deleteSession("user-1", "s1")).toBe(true);
    const sqls = fake.calls.map((c) => c.sql);
    expect(sqls.indexOf("DELETE FROM workout_session_sets WHERE session_id = ?")).toBeLessThan(
      sqls.indexOf("DELETE FROM workout_sessions WHERE id = ?"),
    );
  });
});

describe("db repository: points and shop", () => {
  const account = (overrides: Record<string, unknown> = {}) => ({
    user_id: "user-1",
    balance: 10,
    last_visit_on: "2000-01-01",
    last_session_on: null,
    updated_at: "2000-01-01T00:00:00.000Z",
    ...overrides,
  });

  it("getPointAccount: creates the account when missing", async () => {
    let created = false;
    setHandler((sql) => {
      if (sql.startsWith("INSERT INTO point_accounts")) {
        created = true;
        return { changes: 1 };
      }
      return { rows: created ? [account({ balance: 0 })] : [] };
    });
    const out = await db.getPointAccount("user-1");
    expect(out.balance).toBe(0);
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO point_accounts"))).toBe(true);
  });

  it("getPointAccount: throws when the account still cannot be read", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.getPointAccount("user-1")).rejects.toThrow("point account could not be created");
  });

  it("listThrowItems: fills every type, and ignores unknown types", async () => {
    setHandler(() => ({
      rows: [
        { type: "egg", count: 3 },
        { type: "rose", count: null },
        { type: "bogus", count: 9 },
      ],
    }));
    const out = await db.listThrowItems("user-1");
    expect(out.egg).toBe(3);
    expect(out.rose).toBe(0);
    expect(out.tomato).toBe(0);
    expect(out).not.toHaveProperty("bogus");
  });

  it("getPointsState: credits the daily visit point once per UTC day", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) return { rows: [account()] };
      return { rows: [] };
    });
    const first = await db.getPointsState("user-1");
    expect(first.balance).toBe(11);
    expect(first.today.visitEarned).toBe(true);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE point_accounts"))).toBe(true);

    fake.calls = [];
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) {
        return { rows: [account({ balance: 11, last_visit_on: new Date().toISOString().slice(0, 10) })] };
      }
      return { rows: [] };
    });
    const second = await db.getPointsState("user-1");
    expect(second.balance).toBe(11);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE point_accounts"))).toBe(false);
  });

  it("redeemShopItem: spends the cost, adds the item and logs the spend", async () => {
    const today = new Date().toISOString().slice(0, 10);
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) {
        return { rows: [account({ balance: 10, last_visit_on: today })] };
      }
      return { rows: [], changes: 1 };
    });
    await db.redeemShopItem("user-1", " Tomato ");
    const spend = fake.calls.find((c) => c.sql.startsWith("UPDATE point_accounts SET balance = balance -"))!;
    expect(spend.values.slice(0, 3)).toEqual([3, expect.any(String), "user-1"]);
    const item = fake.calls.find((c) => c.sql.startsWith("INSERT INTO user_throw_items"))!;
    expect(item.values).toEqual(["user-1", "tomato"]);
    const event = fake.calls.find((c) => c.sql.startsWith("INSERT INTO point_events"))!;
    expect(event.values).toEqual([expect.stringMatching(/^pts-/), "user-1", -3, "redeem", "tomato", expect.any(String)]);
  });

  it("redeemShopItem: rejects an unknown item and too few points", async () => {
    await expect(db.redeemShopItem("user-1", "brick")).rejects.toMatchObject({ code: "SHOP_BAD_ITEM" });

    setHandler((sql) => (sql.startsWith("SELECT * FROM point_accounts") ? { rows: [account({ balance: 1 })] } : { rows: [] }));
    await expect(db.redeemShopItem("user-1", "cabbage")).rejects.toMatchObject({ code: "SHOP_NOT_ENOUGH_POINTS" });
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE point_accounts SET balance = balance -"))).toBe(false);
  });
});

describe("db repository: workout lists", () => {
  const listRow = (overrides: Record<string, unknown> = {}) => ({
    id: "list-1",
    name: "Push",
    user_id: "user-1",
    created_at: "2026-01-01",
    ...overrides,
  });

  it("getWorkoutList: null when missing, otherwise the list with its exercises", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.getWorkoutList("user-1", "list-1")).toBeNull();

    setHandler((sql) => (sql.includes("workout_lists") ? { rows: [listRow()] } : { rows: [] }));
    const out = await db.getWorkoutList("user-1", "list-1");
    expect(out).toMatchObject({ id: "list-1", name: "Push", userId: "user-1", exercises: [] });
  });

  it("renameWorkoutList: rejects an empty name before any query", async () => {
    await expect(db.renameWorkoutList("user-1", "list-1", "   ")).rejects.toThrow("name is required");
    expect(fake.calls).toHaveLength(0);
  });

  it("renameWorkoutList: null for a missing list, and a conflict for a name in use", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.renameWorkoutList("user-1", "list-1", "Legs")).toBeNull();

    setHandler((sql) => {
      if (sql.includes("AND id != ?")) return { rows: [listRow({ id: "list-2", name: "Legs" })] };
      return { rows: [listRow()] };
    });
    await expect(db.renameWorkoutList("user-1", "list-1", "Legs")).rejects.toMatchObject({
      code: "WORKOUT_NAME_CONFLICT",
    });
  });

  it("deleteWorkoutList: soft-deletes an owned list, false otherwise", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.deleteWorkoutList("user-1", "list-1")).toBe(false);

    setHandler((sql) => (sql.startsWith("UPDATE workout_lists SET deleted_at") ? { changes: 1 } : { rows: [listRow()] }));
    expect(await db.deleteWorkoutList("user-1", "list-1")).toBe(true);
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_lists SET deleted_at"))).toBe(true);
  });

  it("addExerciseToList: null when the list or exercise is not found", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.addExerciseToList("user-1", "list-1", "ex-1")).toBeNull();

    setHandler((sql) => (sql.startsWith("SELECT id FROM exercises") ? { rows: [] } : { rows: [listRow()] }));
    expect(await db.addExerciseToList("user-1", "list-1", "ex-1")).toBeNull();
  });

  it("normalizePrescription: clamps rest and trims reps; blank input gives empty output", () => {
    expect(db.normalizePrescription(null)).toEqual({});
    expect(db.normalizePrescription({ restSecs: 2, prescribedSets: 99, prescribedReps: "  8-10  " })).toEqual({
      restSecs: 5,
      prescribedSets: 20,
      prescribedReps: "8-10",
    });
    expect(db.normalizePrescription({ restSecs: NaN, prescribedSets: -1, prescribedReps: "  " })).toEqual({
      restSecs: null,
      prescribedSets: null,
      prescribedReps: null,
    });
    expect(db.normalizePrescriptionRest(null)).toBeNull();
    expect(db.normalizePrescriptionRest(5000)).toBe(1800);
  });
});

describe("db repository: uncovered core and PK paths", () => {
  const userRecord = (id = "user-1", overrides: Record<string, unknown> = {}) => ({
    id,
    email: `${id}@example.com`,
    name: id,
    created_at: "2026-01-01T00:00:00.000Z",
    gender: null,
    bodyweight: null,
    bodyweight_unit: null,
    unit: null,
    target_weight: null,
    effort_scale: null,
    effort_scale_off: 0,
    language: null,
    questionnaire: null,
    questionnaire_updated_at: null,
    schedule: null,
    timer_sound: null,
    timer_sound_on: null,
    timer_vibrate: null,
    timer_flash: null,
    show_muscle_bubbles: null,
    meme_mode: null,
    theme: null,
    friend_code: null,
    plan: null,
    ...overrides,
  });

  const listRecord = (overrides: Record<string, unknown> = {}) => ({
    id: "list-1",
    name: "Push",
    user_id: "user-1",
    created_at: "2026-01-01T00:00:00.000Z",
    deleted_at: null,
    is_pk: 0,
    ...overrides,
  });

  const sessionRecord = (overrides: Record<string, unknown> = {}) => ({
    id: "sess-1",
    list_id: "list-1",
    list_name: "Push",
    started_at: "2026-01-01T00:00:00.000Z",
    completed_at: null,
    bodyweight: null,
    bodyweight_unit: "kg",
    ...overrides,
  });

  const setRecord = (overrides: Record<string, unknown> = {}) => ({
    id: "set-1",
    session_id: "sess-1",
    exercise_id: "ex-1",
    set_number: 1,
    reps: 10,
    weight: 20,
    weight_unit: "kg",
    rir: null,
    effort_scale: "rir",
    ...overrides,
  });

  const pkMatchRecord = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "inviting",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipantRecord = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "inviting",
    gender: null,
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Me",
    user_email: "me@example.com",
    user_gender: null,
    ...overrides,
  });

  const installWorkoutCreation = (opts: {
    existingName?: string;
    missingList?: boolean;
    extra?: (sql: string, values: unknown[]) => { rows?: unknown[]; changes?: number } | undefined;
  } = {}) => {
    let baseNameQueries = 0;
    let listId = "";
    let listName = "";
    const listRows = new Map<string, Record<string, unknown>>();
    const sessionRows = new Map<string, Record<string, unknown>>();
    setHandler((sql, values) => {
      const custom = opts.extra?.(sql, values);
      if (custom) return custom;
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) {
        const name = values[1];
        if (opts.existingName && name === opts.existingName && baseNameQueries++ === 0) {
          return { rows: [listRecord({ name: String(name), is_pk: 1 })] };
        }
        return { rows: [] };
      }
      if (sql.startsWith("UPDATE workout_lists SET is_pk = 1")) return { changes: 1 };
      if (sql.startsWith("INSERT INTO workout_lists")) {
        listId = String(values[0]);
        listName = String(values[1]);
        listRows.set(listId, listRecord({ id: listId, name: listName, is_pk: 1 }));
        return { changes: 1 };
      }
      if (sql.startsWith("INSERT INTO workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) {
        const row = listRows.get(String(values[0]));
        return { rows: row && !opts.missingList ? [row] : [] };
      }
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      if (sql.startsWith("SELECT bodyweight, bodyweight_unit FROM users")) return { rows: [] };
      if (sql.startsWith("INSERT INTO workout_sessions")) {
        const id = String(values[0]);
        sessionRows.set(id, sessionRecord({ id, list_id: String(values[1]), list_name: String(values[2]) }));
        return { changes: 1 };
      }
      if (sql.includes("FROM workout_sessions s JOIN")) {
        const row = sessionRows.get(String(values[0]));
        return { rows: row ? [row] : [] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    return {
      get listName() {
        return listName;
      },
    };
  };

  it("parseJson falls back when catalog JSON text is invalid", async () => {
    setHandler(() => ({ rows: [exerciseRow({ secondary_muscles: "{bad" })] }));
    const out = await db.getExercises("user-1");
    expect(out[0].secondary_muscles).toEqual([]);
  });

  it("getUserById parses a string plan and ignores invalid JSON", async () => {
    setHandler(() => ({ rows: [userRecord("user-1", { plan: '{"goal":"slim"}' })] }));
    const valid = await db.getUserById("user-1");
    expect(valid?.plan).toEqual({ goal: "slim" });

    setHandler(() => ({ rows: [userRecord("user-1", { plan: "not-json" })] }));
    const invalid = await db.getUserById("user-1");
    expect(invalid?.plan).toBeNull();
  });

  it("getWorkoutList maps list-exercise prescription and instruction fields", async () => {
    const listExercise = {
      id: "ex-1",
      name: "Squat",
      name_zh: "深蹲",
      name_es: "Sentadilla",
      name_pinyin: "squat",
      name_initials: "sq",
      category: "legs",
      target: "quads",
      equipment: "barbell",
      image: "image.png",
      gif_url: "gif.mp4",
      rest_secs: "45",
      rest_enabled: 0,
      rir_enabled: 1,
      prescribed_sets: 4,
      prescribed_reps: "8-10",
      secondary_muscles: '["glutes"]',
      instructions: '{"en":"Do it"}',
      instruction_steps: '{"en":["Step 1"]}',
      difficulty: 3,
      position: 1,
    };
    setHandler((sql) => {
      if (sql.startsWith("SELECT e.id,")) return { rows: [listExercise] };
      return { rows: [listRecord()] };
    });
    const out = await db.getWorkoutList("user-1", "list-1");
    expect(out?.exercises[0]).toMatchObject({
      restSecs: 45,
      restEnabled: false,
      rirEnabled: true,
      prescribedSets: 4,
      prescribedReps: "8-10",
      secondary_muscles: ["glutes"],
      instructions: { en: "Do it" },
      instruction_steps: { en: ["Step 1"] },
      difficulty: 3,
    });
  });

  it("normalizeRir handles nullish values and rejects an out-of-range rir", async () => {
    setHandler((sql) => {
      if (sql.includes("FROM workout_sessions s JOIN")) return { rows: [sessionRecord()] };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRecord()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { changes: 1 };
    });
    const base = ["user-1", "sess-1", "ex-1", 1, 10, 20, "kg"] as const;
    await db.logSet(...base, null, "rir");
    await db.logSet(...base, "", "rir");
    const inserts = fake.calls.filter((c) => c.sql.startsWith("INSERT INTO workout_session_sets"));
    expect(inserts[0].values[7]).toBeNull();
    expect(inserts[1].values[7]).toBeNull();
    await expect(db.logSet(...base, 42, "rir")).rejects.toThrow("rir must be between 0 and 10");
  });

  it("getPkMatch skips promotion with the wrong participant count", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRecord({ status: "waiting" })] };
      if (sql.startsWith("SELECT p.*, u.name")) return { rows: [pkParticipantRecord()] };
      return { rows: [] };
    });
    expect(await db.getPkMatch("user-1", "m1")).toBeNull();
  });

  it("getPkMatch promotes a waiting match and skips a participant without a session", async () => {
    const readyAt = "2026-01-01T00:00:00.000Z";
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) {
        return { rows: [pkMatchRecord({ status: "waiting" })] };
      }
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRecord({ user_id: "user-1", ready_at: readyAt, session_id: null }),
            pkParticipantRecord({ user_id: "user-2", user_email: "other@example.com", ready_at: readyAt, session_id: "sess-2" }),
          ],
        };
      }
      if (sql.startsWith("SELECT pp.*, e.name")) return { rows: [] };
      return { changes: 1 };
    });
    const out = await db.getPkMatch("user-1", "m1");
    expect(out?.status).toBe("active");
    expect(fake.calls.some((c) => c.sql === "UPDATE workout_sessions SET started_at = ? WHERE id = ?")).toBe(true);
  });

  it("getPkContext reports a missing match and a missing participant", async () => {
    setHandler(() => ({ rows: [] }));
    await expect(db.respondPkMatch("user-1", "m1", true)).rejects.toMatchObject({ code: "PK_NOT_FOUND" });

    setHandler((sql) =>
      sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")
        ? { rows: [pkMatchRecord({ creator_id: "user-2", status: "inviting" })] }
        : { rows: [] },
    );
    await expect(db.respondPkMatch("user-1", "m1", true)).rejects.toMatchObject({ code: "PK_FORBIDDEN" });
  });

  it("createPkMatch rejects a pair that already has an open match", async () => {
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRecord(String(values[0]))] };
      if (sql.startsWith("SELECT id FROM friendships WHERE status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("SELECT m.id FROM pk_matches m")) return { rows: values.length === 2 ? [{ id: "open-1" }] : [] };
      return { rows: [] };
    });
    await expect(db.createPkMatch("user-1", "user-2")).rejects.toMatchObject({ code: "PK_CONFLICT" });
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO pk_matches"))).toBe(false);
  });

  it("createPkMatch creates the match and returns it", async () => {
    let createdId = "";
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRecord(String(values[0]))] };
      if (sql.startsWith("SELECT id FROM friendships WHERE status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("SELECT m.id FROM pk_matches m")) return { rows: [] };
      if (sql.startsWith("INSERT INTO pk_matches")) {
        createdId = String(values[0]);
        return { changes: 1 };
      }
      if (sql.startsWith("INSERT INTO pk_participants")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) {
        return { rows: [pkMatchRecord({ id: String(values[0]), creator_id: "user-1", status: "inviting" })] };
      }
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRecord({ user_id: "user-1" }),
            pkParticipantRecord({ user_id: "user-2", user_email: "other@example.com" }),
          ],
        };
      }
      if (sql.startsWith("SELECT pp.*, e.name")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.createPkMatch("user-1", "user-2");
    expect(out?.id).toBe(createdId);
    expect(out?.status).toBe("inviting");
  });

  it("createPkMatch removes itself when an older open match wins the race", async () => {
    let createdId = "";
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRecord(String(values[0]))] };
      if (sql.startsWith("SELECT id FROM friendships WHERE status = 'accepted'")) return { rows: [{ id: "f1" }] };
      if (sql.startsWith("SELECT m.id FROM pk_matches m")) {
        return { rows: values.length === 6 ? [{ id: "older-1" }] : [] };
      }
      if (sql.startsWith("INSERT INTO pk_matches")) {
        createdId = String(values[0]);
        return { changes: 1 };
      }
      if (sql.startsWith("INSERT INTO pk_participants")) return { changes: 1 };
      if (sql.startsWith("DELETE ")) return { changes: 1 };
      return { rows: [] };
    });
    await expect(db.createPkMatch("user-1", "user-2")).rejects.toMatchObject({ code: "PK_CONFLICT" });
    const deletedMatch = fake.calls.find((c) => c.sql === "DELETE FROM pk_matches WHERE id = ?");
    expect(deletedMatch?.values).toEqual([createdId]);
  });

  it("deletePkMatchForUser deletes a finished match and returns the other ids", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT id, status FROM pk_matches")) return { rows: [{ id: "m1", status: "finished" }] };
      if (sql.startsWith("SELECT user_id FROM pk_participants")) {
        return { rows: [{ user_id: "user-1" }, { user_id: "user-2" }] };
      }
      if (sql.startsWith("DELETE ")) return { changes: 1 };
      return { rows: [] };
    });
    expect(await db.deletePkMatchForUser("user-1", "m1")).toEqual({ otherIds: ["user-2"] });

    setHandler(() => ({ rows: [] }));
    expect(await db.deletePkMatchForUser("user-1", "m1")).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT id, status FROM pk_matches")) return { rows: [{ id: "m1", status: "active" }] };
      return { rows: [] };
    });
    expect(await db.deletePkMatchForUser("user-1", "m1")).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT id, status FROM pk_matches")) return { rows: [{ id: "m1", status: "finished" }] };
      if (sql.startsWith("SELECT user_id FROM pk_participants")) return { rows: [{ user_id: "user-2" }] };
      return { rows: [] };
    });
    expect(await db.deletePkMatchForUser("user-1", "m1")).toBeNull();
  });

  it("createPkSession adds a counter suffix when the base name exists", async () => {
    const state = installWorkoutCreation({ existingName: "PK with Bo" });
    const out = await db.createPkSession("user-1", "m1", ["ex-1"], "Bo");
    expect(state.listName).toBe("PK with Bo #2");
    expect(out.list.name).toBe("PK with Bo #2");
    expect(out.session.id).toBeTruthy();
  });

  it("createPkSession rejects when the list could not be read back", async () => {
    installWorkoutCreation({ missingList: true });
    await expect(db.createPkSession("user-1", "m1", ["ex-1"], "Bo")).rejects.toMatchObject({
      code: "PK_BAD_REQUEST",
    });
  });

  it("readyPkMatch rejects when the existing match cannot be read again", async () => {
    const readyAt = "2026-01-01T00:00:00.000Z";
    const match = pkMatchRecord({ id: "m1", status: "planning" });
    const self = pkParticipantRecord({ user_id: "user-1", status: "ready", ready_at: readyAt, session_id: "sess-existing" });
    const other = pkParticipantRecord({ user_id: "user-2", user_email: "other@example.com" });
    let matchReads = 0;
    installWorkoutCreation({
      extra: (sql) => {
        if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) {
          matchReads += 1;
          return { rows: matchReads === 1 ? [match] : [] };
        }
        if (sql.startsWith("SELECT p.*, u.name")) return { rows: [self, other] };
        if (sql.includes("FROM workout_sessions s JOIN")) {
          return { rows: [sessionRecord({ id: "sess-existing", list_id: "list-existing" })] };
        }
        if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
        return undefined;
      },
    });
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_NOT_FOUND" });
    expect(matchReads).toBe(2);
  });

  it("readyPkMatch rejects when the match disappears after the ready batch", async () => {
    const match = pkMatchRecord({ id: "m1", status: "planning" });
    const self = pkParticipantRecord({ user_id: "user-1", status: "planning" });
    const other = pkParticipantRecord({ user_id: "user-2", user_email: "other@example.com" });
    let matchReads = 0;
    installWorkoutCreation({
      extra: (sql) => {
        if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) {
          matchReads += 1;
          return { rows: matchReads === 1 ? [match] : [] };
        }
        if (sql.startsWith("SELECT p.*, u.name")) return { rows: [self, other] };
        if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { rows: [{ exercise_id: "ex-1" }] };
        if (sql.startsWith("UPDATE pk_")) return { changes: 1 };
        return undefined;
      },
    });
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_NOT_FOUND" });
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE pk_participants SET status = ?, ready_at"))).toBe(true);
  });

  it("awardSessionPoints skips a weighted set with no reps", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts")) {
        return { rows: [{ user_id: "user-1", balance: 10, last_session_on: new Date().toISOString().slice(0, 10), updated_at: "2026-01-01" }] };
      }
      return { rows: [] };
    });
    const out = await db.awardSessionPoints("user-1", "sess-1", [
      setRecord({ weight: 100, reps: 0 }),
    ] as never);
    expect(out).toEqual({ earned: 0, records: 0, balance: 10 });
  });

  it("getSessionSetsForSessions appends multiple sets for one session", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT s.* FROM workout_sessions s")) return { rows: [sessionRecord()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id IN")) {
        return { rows: [setRecord({ id: "set-1", set_number: 1 }), setRecord({ id: "set-2", set_number: 2 })] };
      }
      return { rows: [] };
    });
    const out = await db.listAllSessionsForUser("user-1");
    expect(out[0].sets).toHaveLength(2);
  });

  it("logWeighIn and deleteWeighIn complete when the canonical bodyweight update fails", async () => {
    const weighIn = { id: "w1", user_id: "user-1", weight: 80, unit: "kg", logged_at: "2026-01-01T00:00:00.000Z" };
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE user_id = ? ORDER BY logged_at DESC")) return { rows: [weighIn] };
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE id = ?")) return { rows: [weighIn] };
      if (sql.startsWith("UPDATE users SET bodyweight")) throw new Error("bodyweight update failed");
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRecord("user-1")] };
      return { changes: 1 };
    });
    const logged = await db.logWeighIn("user-1", 80, "kg", "2026-01-01T00:00:00.000Z");
    expect(logged.entry.id).toBe("w1");

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE id = ? AND user_id = ?")) return { rows: [weighIn] };
      if (sql.startsWith("SELECT * FROM bodyweight_log WHERE user_id = ? ORDER BY logged_at DESC")) return { rows: [] };
      if (sql.startsWith("UPDATE users SET bodyweight")) throw new Error("bodyweight update failed");
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRecord("user-1")] };
      return { changes: 1 };
    });
    const deleted = await db.deleteWeighIn("user-1", "w1");
    expect(deleted?.user?.id).toBe("user-1");
  });
});

describe("db repository: uncovered list, session, and profile paths", () => {
  const listRow = (overrides: Record<string, unknown> = {}) => ({
    id: "list-1",
    name: "Push",
    user_id: "user-1",
    created_at: "2026-01-01T00:00:00.000Z",
    deleted_at: null,
    is_pk: 0,
    ...overrides,
  });

  const sessionRow = (overrides: Record<string, unknown> = {}) => ({
    id: "sess-1",
    list_id: "list-1",
    list_name: "Push",
    started_at: "2026-01-01T00:00:00.000Z",
    completed_at: null,
    bodyweight: null,
    bodyweight_unit: "kg",
    ...overrides,
  });

  const profileRow = (overrides: Record<string, unknown> = {}) => ({
    id: "user-1",
    email: "me@example.com",
    name: "Me",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  });

  type ExtraHandler = (sql: string, values: unknown[]) => { rows?: unknown[]; changes?: number } | undefined;

  const baseListHandler = (extra?: ExtraHandler): Handler => (sql, values) => {
    const custom = extra?.(sql, values);
    if (custom) return custom;
    if (sql.startsWith("UPDATE workout_lists SET is_pk = 1")) return { changes: 1 };
    if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
    if (sql.startsWith("SELECT e.id,")) return { rows: [] };
    return { rows: [] };
  };

  const profileHandler = (extra?: ExtraHandler): Handler => (sql, values) => {
    const custom = extra?.(sql, values);
    if (custom) return custom;
    if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [profileRow()] };
    if (sql.startsWith("UPDATE users SET ")) return { changes: 1 };
    if (sql.startsWith("SELECT id FROM users WHERE email = ?")) return { rows: [] };
    return { rows: [] };
  };

  it("findWorkoutListByNameInsensitive ignores a blank or non-string name", async () => {
    expect(await db.findWorkoutListByNameInsensitive("user-1", "   ")).toBeNull();
    expect(await db.findWorkoutListByNameInsensitive("user-1", 42)).toBeNull();
    expect(fake.calls).toHaveLength(0);
  });

  it("createWorkoutList rejects a duplicate name", async () => {
    setHandler(
      baseListHandler((sql) => {
        if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) {
          return { rows: [listRow({ id: "existing" })] };
        }
        return undefined;
      }),
    );
    await expect(db.createWorkoutList("user-1", "Push", null)).rejects.toMatchObject({
      code: "WORKOUT_NAME_CONFLICT",
    });
  });

  it("createWorkoutList seeds valid entries and skips invalid ones", async () => {
    setHandler(
      baseListHandler((sql) => {
        if (sql.startsWith("INSERT INTO workout_list")) return { changes: 1 };
        return undefined;
      }),
    );
    const seed = [
      { exerciseId: "ex-1", restSecs: 30, prescribedSets: 3, prescribedReps: "8" },
      null,
      {},
      { exerciseId: "" },
    ] as unknown as Parameters<typeof db.createWorkoutList>[3];
    const out = await db.createWorkoutList("user-1", "Plan", null, seed, true);
    expect(out?.id).toBe("list-1");
    const inserts = fake.calls.filter((c) => c.sql.startsWith("INSERT INTO workout_list_exercises"));
    expect(inserts).toHaveLength(1);
    expect(inserts[0].values).toEqual(expect.arrayContaining(["ex-1", 30, 3, "8", 1]));
  });

  it("createWorkoutList adds a single exercise when no seed list is given", async () => {
    setHandler(
      baseListHandler((sql) => {
        if (sql.startsWith("INSERT INTO workout_list")) return { changes: 1 };
        return undefined;
      }),
    );
    const out = await db.createWorkoutList("user-1", "Solo", "ex-1", null);
    expect(out?.id).toBe("list-1");
    expect(
      fake.calls.some((c) => c.sql.startsWith("INSERT INTO workout_list_exercises (list_id, exercise_id, added_at, position)")),
    ).toBe(true);
  });

  it("createWorkoutList turns a batch race into a conflict or rethrows", async () => {
    let lookups = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) {
        lookups += 1;
        return { rows: lookups === 2 ? [listRow({ id: "raced" })] : [] };
      }
      if (sql.startsWith("INSERT INTO workout_lists")) throw new Error("boom");
      return { rows: [] };
    });
    await expect(db.createWorkoutList("user-1", "Push", null)).rejects.toMatchObject({
      code: "WORKOUT_NAME_CONFLICT",
    });

    lookups = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) {
        lookups += 1;
        return { rows: [] };
      }
      if (sql.startsWith("INSERT INTO workout_lists")) throw new Error("boom");
      return { rows: [] };
    });
    await expect(db.createWorkoutList("user-1", "Push", null)).rejects.toThrow("boom");
  });

  it("renameWorkoutList returns the list unchanged for the same name", async () => {
    setHandler(baseListHandler((sql) =>
      sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")
        ? { rows: [listRow({ name: "Push" })] }
        : undefined,
    ));
    const out = await db.renameWorkoutList("user-1", "list-1", "Push");
    expect(out?.name).toBe("Push");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_lists SET name"))).toBe(false);
  });

  it("renameWorkoutList updates an available name", async () => {
    let reads = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) {
        reads += 1;
        return { rows: [listRow({ name: reads === 1 ? "Old" : "New" })] };
      }
      if (sql.includes("AND id != ?")) return { rows: [] };
      if (sql.startsWith("UPDATE workout_lists SET name")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.renameWorkoutList("user-1", "list-1", "New");
    expect(out?.name).toBe("New");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_lists SET name"))).toBe(true);
  });

  it("renameWorkoutList maps an update race to a conflict or rethrows", async () => {
    let checks = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) {
        return { rows: [listRow({ name: "Old" })] };
      }
      if (sql.includes("AND id != ?")) {
        checks += 1;
        return { rows: checks === 2 ? [listRow({ id: "raced", name: "New" })] : [] };
      }
      if (sql.startsWith("UPDATE workout_lists SET name")) throw new Error("constraint");
      return { rows: [] };
    });
    await expect(db.renameWorkoutList("user-1", "list-1", "New")).rejects.toMatchObject({
      code: "WORKOUT_NAME_CONFLICT",
    });

    checks = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) {
        return { rows: [listRow({ name: "Old" })] };
      }
      if (sql.includes("AND id != ?")) {
        checks += 1;
        return { rows: [] };
      }
      if (sql.startsWith("UPDATE workout_lists SET name")) throw new Error("constraint");
      return { rows: [] };
    });
    await expect(db.renameWorkoutList("user-1", "list-1", "New")).rejects.toThrow("constraint");
  });

  it("addExerciseToList adds an exercise and ignores a failed prescription refresh", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT id FROM exercises")) return { rows: [{ id: "ex-1" }] };
      if (sql.startsWith("INSERT INTO workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("UPDATE workout_list_exercises SET prescribed_sets")) throw new Error("ignored");
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.addExerciseToList("user-1", "list-1", "ex-1", {
      restSecs: 45,
      prescribedSets: 3,
      prescribedReps: "8-10",
    });
    expect(out?.id).toBe("list-1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_list_exercises SET prescribed_sets"))).toBe(true);
  });

  it("removeExerciseFromList handles a missing list and a successful removal", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.removeExerciseFromList("user-1", "list-1", "ex-1")).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("DELETE FROM workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.removeExerciseFromList("user-1", "list-1", "ex-1");
    expect(out?.id).toBe("list-1");
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM workout_list_exercises"))).toBe(true);
  });

  it("reorderListExercises validates input, handles races, and updates positions", async () => {
    expect(await db.reorderListExercises("user-1", "list-1", "ex-1")).toBeNull();
    expect(await db.reorderListExercises("user-1", "list-1", [])).toBeNull();
    expect(await db.reorderListExercises("user-1", "list-1", Array.from({ length: 201 }, (_, i) => `ex-${i}`))).toBeNull();
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1", 2])).toBeNull();
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1", "ex-1"])).toBeNull();

    setHandler(() => ({ rows: [] }));
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1"])).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT exercise_id FROM workout_list_exercises")) return { rows: [{ exercise_id: "ex-1" }] };
      return { rows: [] };
    });
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1", "ex-2"])).toBeNull();
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-2"])).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT exercise_id FROM workout_list_exercises")) return { rows: [{ exercise_id: "ex-1" }] };
      if (sql.startsWith("UPDATE workout_list_exercises SET position")) throw new Error("batch failed");
      return { rows: [] };
    });
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1"])).toBeNull();

    let batchCalls = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT exercise_id FROM workout_list_exercises")) return { rows: [{ exercise_id: "ex-1" }] };
      if (sql.startsWith("UPDATE workout_list_exercises SET position")) {
        batchCalls += 1;
        return { changes: 1 };
      }
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.reorderListExercises("user-1", "list-1", ["ex-1"]);
    expect(out?.id).toBe("list-1");
    expect(batchCalls).toBe(1);
  });

  it("rirEligibleExercise rejects cardio and stretching only", () => {
    expect(db.rirEligibleExercise(null)).toBe(true);
    expect(db.rirEligibleExercise(undefined)).toBe(true);
    expect(db.rirEligibleExercise({ category: "cardio", name: "Run" })).toBe(false);
    expect(db.rirEligibleExercise({ category: "legs", name: "Hamstring stretch" })).toBe(false);
    expect(db.rirEligibleExercise({ category: "legs", name: "Squat" })).toBe(true);
  });

  it("updateExerciseSettings returns null when the list or link is missing", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.updateExerciseSettings("user-1", "list-1", "ex-1", { restSecs: 60 })).toBeNull();

    setHandler((sql) =>
      sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")
        ? { rows: [listRow()] }
        : { rows: [] },
    );
    expect(await db.updateExerciseSettings("user-1", "list-1", "ex-1", { restSecs: 60 })).toBeNull();
  });

  it("updateExerciseSettings validates rest and updates all fields", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT list_id FROM workout_list_exercises")) return { rows: [{ list_id: "list-1" }] };
      if (sql.startsWith("SELECT category, name FROM exercises")) return { rows: [{ category: "legs", name: "Squat" }] };
      if (sql.startsWith("UPDATE workout_list_exercises SET")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    await expect(db.updateExerciseSettings("user-1", "list-1", "ex-1", { restSecs: 3 })).rejects.toThrow(
      "restSecs must be between 5 and 1800",
    );
    const out = await db.updateExerciseSettings("user-1", "list-1", "ex-1", {
      restSecs: "45",
      prescribedSets: 3,
      prescribedReps: " 8-10 ",
      restEnabled: false,
      rirEnabled: true,
    });
    expect(out?.id).toBe("list-1");
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_list_exercises SET"));
    expect(update?.values).toEqual([45, 3, "8-10", 0, 1, "list-1", "ex-1"]);
  });

  it("updateExerciseSettings rejects rir for cardio and tolerates a failed fetch", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT list_id FROM workout_list_exercises")) return { rows: [{ list_id: "list-1" }] };
      if (sql.startsWith("SELECT category, name FROM exercises")) return { rows: [{ category: "cardio", name: "Run" }] };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    await expect(
      db.updateExerciseSettings("user-1", "list-1", "ex-1", { rirEnabled: true }),
    ).rejects.toThrow("RIR logging does not apply to stretching or cardio exercises");

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT list_id FROM workout_list_exercises")) return { rows: [{ list_id: "list-1" }] };
      if (sql.startsWith("SELECT category, name FROM exercises")) throw new Error("no exercise table");
      if (sql.startsWith("UPDATE workout_list_exercises SET")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.updateExerciseSettings("user-1", "list-1", "ex-1", { rirEnabled: true });
    expect(out?.id).toBe("list-1");
  });

  it("updateExerciseSettings handles null prescriptions and an empty update", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT list_id FROM workout_list_exercises")) return { rows: [{ list_id: "list-1" }] };
      if (sql.startsWith("UPDATE workout_list_exercises SET")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    expect((await db.updateExerciseSettings("user-1", "list-1", "ex-1", {}))?.id).toBe("list-1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE workout_list_exercises SET"))).toBe(false);

    const out = await db.updateExerciseSettings("user-1", "list-1", "ex-1", {
      prescribedSets: 0,
      prescribedReps: "   ",
    });
    expect(out?.id).toBe("list-1");
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_list_exercises SET"));
    expect(update?.values.slice(0, 2)).toEqual([null, null]);
  });

  it("createSession still succeeds when the owner bodyweight lookup fails", async () => {
    let sessionId = "";
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRow()] };
      if (sql.startsWith("SELECT bodyweight, bodyweight_unit FROM users")) throw new Error("no owner");
      if (sql.startsWith("INSERT INTO workout_sessions")) {
        sessionId = String(values[0]);
        return { changes: 1 };
      }
      if (sql.includes("FROM workout_sessions s JOIN")) {
        return { rows: [sessionRow({ id: sessionId, list_id: "list-1" })] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    const out = await db.createSession("user-1", "list-1");
    expect(out?.id).toBe(sessionId);
  });

  it("markPkLists swallows a failed update and still marks the isolate", async () => {
    (db as unknown as { _pkListsMarked: boolean })._pkListsMarked = false;
    setHandler((sql) => {
      if (sql.startsWith("UPDATE workout_lists SET is_pk = 1")) throw new Error("no table");
      return { rows: [] };
    });
    await db.markPkLists();
    expect((db as unknown as { _pkListsMarked: boolean })._pkListsMarked).toBe(true);
  });

  it("logSet, deleteSet, and updateSet return null without an owned session", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.logSet("user-1", "sess-1", "ex-1", 1, 10, 20, "kg", 2, "rir")).toBeNull();
    expect(await db.deleteSet("user-1", "sess-1", "set-1")).toBeNull();
    expect(await db.updateSet("user-1", "sess-1", "set-1", 10, 20, "kg", 2, "rir")).toBeNull();
  });

  it("updateSet writes the rir and effort scale fields", async () => {
    setHandler((sql) => {
      if (sql.includes("FROM workout_sessions s JOIN")) return { rows: [sessionRow()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      if (sql.startsWith("UPDATE workout_session_sets SET")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRow()] };
      return { rows: [] };
    });
    const out = await db.updateSet("user-1", "sess-1", "set-1", 10, 20, "kg", 8, "rpe");
    expect(out?.id).toBe("sess-1");
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_session_sets SET"));
    expect(update?.values).toEqual([10, 20, "kg", 8, "rpe", "set-1", "sess-1"]);
  });

  it("deleteSessionsForList deletes sets and sessions when any exist", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.deleteSessionsForList("user-1", "list-1")).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT id FROM workout_sessions WHERE list_id = ?")) return { rows: [{ id: "s1" }] };
      if (sql.startsWith("DELETE ")) return { changes: 1 };
      return { rows: [listRow()] };
    });
    expect(await db.deleteSessionsForList("user-1", "list-1")).toEqual({ deleted: 1 });
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM workout_session_sets"))).toBe(true);

    setHandler((sql) => {
      if (sql.startsWith("SELECT id FROM workout_sessions WHERE list_id = ?")) return { rows: [] };
      return { rows: [listRow()] };
    });
    expect(await db.deleteSessionsForList("user-1", "list-1")).toEqual({ deleted: 0 });
  });

  it("updateUserProfile updates bodyweight and units, validating each", async () => {
    setHandler(profileHandler());
    const out = await db.updateUserProfile("user-1", { bodyweight: 80, bodyweightUnit: "lbs" });
    expect(out?.id).toBe("user-1");
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET bodyweight = ?, bodyweight_unit = ? WHERE id = ?")).toBe(true);

    setHandler(profileHandler());
    await db.updateUserProfile("user-1", { bodyweight: 80 });
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET bodyweight = ? WHERE id = ?")).toBe(true);

    setHandler(profileHandler());
    await db.updateUserProfile("user-1", { bodyweightUnit: "kg" });
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET bodyweight_unit = ? WHERE id = ?")).toBe(true);

    await expect(db.updateUserProfile("user-1", { bodyweight: 0 })).rejects.toThrow("bodyweight must be positive");
    await expect(db.updateUserProfile("user-1", { unit: "stone" })).rejects.toThrow("unit must be kg or lbs");
  });

  it("updateUserProfile validates and updates the display name", async () => {
    setHandler(profileHandler());
    const out = await db.updateUserProfile("user-1", { name: "Bob" });
    expect(out?.id).toBe("user-1");
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET name = ? WHERE id = ?")?.values).toEqual([
      "Bob",
      "user-1",
    ]);

    setHandler(profileHandler());
    expect(await db.updateUserProfile("user-1", { name: "A" })).toBeNull();
  });

  it("updateUserProfile validates email availability and update errors", async () => {
    expect(await db.updateUserProfile("user-1", { email: "   " })).toBeNull();

    setHandler(() => ({ rows: [] }));
    expect(await db.updateUserProfile("user-1", { email: "new@example.com" })).toBeNull();

    setHandler(
      profileHandler((sql) => {
        if (sql.startsWith("SELECT id FROM users WHERE email = ?")) return { rows: [{ id: "user-2" }] };
        return undefined;
      }),
    );
    await expect(db.updateUserProfile("user-1", { email: "new@example.com" })).rejects.toMatchObject({
      code: "EMAIL_TAKEN",
    });

    setHandler(profileHandler());
    const out = await db.updateUserProfile("user-1", { email: " New@Example.com " });
    expect(out?.id).toBe("user-1");
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET email = ? WHERE id = ?")?.values).toEqual([
      "new@example.com",
      "user-1",
    ]);

    setHandler(
      profileHandler((sql) => {
        if (sql.startsWith("UPDATE users SET email")) throw new Error("UNIQUE constraint failed");
        return undefined;
      }),
    );
    await expect(db.updateUserProfile("user-1", { email: "new@example.com" })).rejects.toMatchObject({
      code: "EMAIL_TAKEN",
    });

    setHandler(
      profileHandler((sql) => {
        if (sql.startsWith("UPDATE users SET email")) throw "unique violation";
        return undefined;
      }),
    );
    await expect(db.updateUserProfile("user-1", { email: "new@example.com" })).rejects.toMatchObject({
      code: "EMAIL_TAKEN",
    });

    setHandler(
      profileHandler((sql) => {
        if (sql.startsWith("UPDATE users SET email")) throw new Error("disk full");
        return undefined;
      }),
    );
    await expect(db.updateUserProfile("user-1", { email: "new@example.com" })).rejects.toThrow("disk full");
  });

  it("updateUserProfile handles gender, preferences, schedule, plan, and timers", async () => {
    setHandler(profileHandler());
    const out = await db.updateUserProfile("user-1", {
      gender: "female",
      effortScale: "rpe",
      language: "zh",
      schedule: { mode: "fixed", weekStartsOn: 1, fixed: { "1": "list-1" } },
      plan: { goal: "slim" },
      timerSound: "chime",
      timerPlaySound: true,
      timerVibrate: false,
      timerFlash: true,
      showMuscleBubbles: false,
      memeMode: "cat",
      theme: "forest",
    });
    expect(out?.id).toBe("user-1");
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET gender = ? WHERE id = ?")?.values).toEqual([
      "female",
      "user-1",
    ]);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET effort_scale = ? WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET language = ? WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET schedule = ? WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET plan = ? WHERE id = ?")).toBe(true);
    const timerUpdate = fake.calls.find((c) => c.sql.startsWith("UPDATE users SET timer_sound = ?"));
    expect(timerUpdate?.values).toEqual(["chime", 1, 0, 1, "user-1"]);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET show_muscle_bubbles = ? WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET meme_mode = ? WHERE id = ?")).toBe(true);
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET theme = ? WHERE id = ?")).toBe(true);

    setHandler(profileHandler());
    expect(await db.updateUserProfile("user-1", { gender: "unknown" })).toBeNull();

    setHandler(profileHandler());
    const cleared = await db.updateUserProfile("user-1", { gender: null });
    expect(cleared?.id).toBe("user-1");

    setHandler(profileHandler());
    await db.updateUserProfile("user-1", { schedule: null });
    expect(
      fake.calls.filter((c) => c.sql === "UPDATE users SET schedule = ? WHERE id = ?").at(-1)?.values,
    ).toEqual([null, "user-1"]);

    setHandler(profileHandler());
    await db.updateUserProfile("user-1", { plan: null });
    expect(
      fake.calls.filter((c) => c.sql === "UPDATE users SET plan = ? WHERE id = ?").at(-1)?.values,
    ).toEqual([null, "user-1"]);
  });

  it("updateUserGender delegates to the profile update", async () => {
    setHandler(profileHandler());
    const out = await db.updateUserGender("user-1", "female");
    expect(out?.id).toBe("user-1");
    expect(fake.calls.some((c) => c.sql === "UPDATE users SET gender = ? WHERE id = ?")).toBe(true);
  });

  it("saveQuestionnaire saves valid answers and returns null for a missing user", async () => {
    setHandler(() => ({ rows: [] }));
    expect(
      await db.saveQuestionnaire("user-1", {
        goal: "slim",
        experience: "beginner",
        daysPerWeek: 3,
        equipment: "gym",
      }),
    ).toBeNull();

    setHandler(profileHandler((sql) => {
      if (sql.startsWith("SELECT id FROM users WHERE id = ?")) return { rows: [{ id: "user-1" }] };
      if (sql.startsWith("UPDATE users SET questionnaire")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [profileRow()] };
      return undefined;
    }));
    const out = await db.saveQuestionnaire("user-1", {
      goal: "slim",
      experience: "beginner",
      daysPerWeek: 3,
      equipment: "gym",
    });
    expect(out?.id).toBe("user-1");
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE users SET questionnaire"))).toBe(true);
  });

  it("deleteUser swallows failures from optional legacy tables", async () => {
    const legacy = [
      "DELETE FROM bodyweight_log",
      "DELETE FROM exercise_media",
      "DELETE FROM friendships",
      "DELETE FROM monthly_report_log",
      "DELETE FROM pk_exercise_proposals",
      "DELETE FROM pk_participants",
      "DELETE FROM pk_matches",
      "DELETE FROM throws",
      "DELETE FROM realtime_tickets",
    ];
    setHandler((sql) => {
      if (sql.startsWith("DELETE FROM users WHERE id = ?")) return { changes: 1 };
      if (legacy.some((prefix) => sql.startsWith(prefix))) throw new Error("legacy table missing");
      return { changes: 1 };
    });
    expect(await db.deleteUser("user-1")).toBe(true);
  });

  it("resetDemoData returns the final batch change count", async () => {
    setHandler((sql) => {
      if (sql === "DELETE FROM users WHERE email != ?") {
        return { changes: 3, meta: { changes: 3 } } as unknown as { changes?: number };
      }
      return { changes: 0 };
    });
    expect(await db.resetDemoData()).toEqual({ deletedUsers: 3 });
  });

  it("resetDemoData ignores failed cleanup statements before the batch", async () => {
    setHandler((sql) => {
      if (sql === "DELETE FROM users WHERE email != ?") {
        return { changes: 2, meta: { changes: 2 } } as unknown as { changes?: number };
      }
      if (
        sql.startsWith("DELETE FROM bodyweight_log") ||
        sql.startsWith("DELETE FROM exercise_media") ||
        sql.startsWith("DELETE FROM friendships") ||
        sql.startsWith("DELETE FROM monthly_report_log") ||
        sql.startsWith("DELETE FROM pk_exercise_proposals") ||
        sql.startsWith("DELETE FROM pk_participants") ||
        sql.startsWith("DELETE FROM pk_matches") ||
        sql.startsWith("DELETE FROM throws") ||
        sql.startsWith("DELETE FROM realtime_tickets")
      ) {
        throw new Error("legacy table missing");
      }
      return { changes: 0 };
    });
    expect(await db.resetDemoData()).toEqual({ deletedUsers: 2 });
  });

  it("createPkSession stops adding suffixes after 99 attempts", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) {
        return { rows: [listRow()] };
      }
      return { rows: [] };
    });
    await expect(
      db.createPkSession("user-1", "match-1", ["ex-1"], "Rival"),
    ).rejects.toMatchObject({ code: "WORKOUT_NAME_CONFLICT" });
  });

  it("completeSession returns null for a missing owned session", async () => {
    setHandler(() => ({ rows: [] }));
    expect(await db.completeSession("user-1", "sess-1")).toBeNull();
  });

  it("updateUserProfile updates the display unit", async () => {
    setHandler(profileHandler());
    await db.updateUserProfile("user-1", { unit: "lbs" });
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET unit = ? WHERE id = ?")?.values).toEqual([
      "lbs",
      "user-1",
    ]);
  });
});

describe("db repository: remaining branch coverage", () => {
  const userRec = (overrides: Record<string, unknown> = {}) => ({
    id: "user-1",
    email: "me@example.com",
    password_hash: "hash",
    created_at: "2026-01-01T00:00:00.000Z",
    gender: null,
    name: "Me",
    language: null,
    bodyweight: null,
    bodyweight_unit: null,
    unit: null,
    target_weight: null,
    effort_scale: null,
    effort_scale_off: 0,
    questionnaire: null,
    questionnaire_updated_at: null,
    schedule: null,
    timer_sound: null,
    timer_sound_on: null,
    timer_vibrate: null,
    timer_flash: null,
    show_muscle_bubbles: null,
    meme_mode: null,
    theme: null,
    friend_code: null,
    plan: null,
    ...overrides,
  });

  const listRec = (overrides: Record<string, unknown> = {}) => ({
    id: "list-1",
    name: "Push",
    user_id: "user-1",
    created_at: "2026-01-01T00:00:00.000Z",
    deleted_at: null,
    is_pk: 0,
    ...overrides,
  });

  const sessionRec = (overrides: Record<string, unknown> = {}) => ({
    id: "sess-1",
    list_id: "list-1",
    list_name: "Push",
    started_at: "2026-01-01T00:00:00.000Z",
    completed_at: null,
    bodyweight: null,
    bodyweight_unit: "kg",
    ...overrides,
  });

  const setRec = (overrides: Record<string, unknown> = {}) => ({
    id: "set-1",
    session_id: "sess-1",
    exercise_id: "ex-1",
    set_number: 1,
    reps: 10,
    weight: 20,
    weight_unit: "kg",
    rir: null,
    effort_scale: "rir",
    ...overrides,
  });

  const pkMatchRec = (overrides: Record<string, unknown> = {}) => ({
    id: "m1",
    creator_id: "user-1",
    status: "inviting",
    result: null,
    created_at: "2026-01-01T00:00:00.000Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  });

  const pkParticipantRec = (overrides: Record<string, unknown> = {}) => ({
    match_id: "m1",
    user_id: "user-1",
    role: "creator",
    status: "inviting",
    gender: null,
    ready_at: null,
    finished_at: null,
    session_id: null,
    user_name: "Me",
    user_email: "me@example.com",
    user_gender: null,
    ...overrides,
  });

  it("maps every user profile fallback and parses object/non-object plans", async () => {
    const variants = [
      userRec({
        unit: "lbs",
        effort_scale_off: 1,
        timer_sound: "off",
        timer_sound_on: null,
        timer_vibrate: null,
        timer_flash: null,
        show_muscle_bubbles: null,
        plan: { goal: "slim" },
      }),
      userRec({
        timer_sound: null,
        timer_sound_on: undefined,
        timer_vibrate: undefined,
        timer_flash: undefined,
        show_muscle_bubbles: undefined,
        plan: "123",
      }),
      userRec({
        timer_sound: "chime",
        timer_sound_on: 0,
        timer_vibrate: 0,
        timer_flash: 0,
        show_muscle_bubbles: 0,
      }),
      userRec({ timer_sound_on: 1, timer_vibrate: 2, timer_flash: 2, show_muscle_bubbles: 2 }),
    ];
    setHandler(() => ({ rows: [variants[0]] }));
    const first = await db.getUserById("user-1");
    expect(first).toMatchObject({
      unit: "lbs",
      effortScale: "off",
      timerPlaySound: 0,
      timerVibrate: 1,
      timerFlash: 0,
      showMuscleBubbles: 1,
      plan: { goal: "slim" },
    });
    setHandler(() => ({ rows: [variants[1]] }));
    const second = await db.getUserById("user-1");
    expect(second).toMatchObject({ plan: null, timerPlaySound: 1 });
    setHandler(() => ({ rows: [variants[2]] }));
    const third = await db.getUserById("user-1");
    expect(third).toMatchObject({ timerPlaySound: 0, timerVibrate: 0, timerFlash: 0, showMuscleBubbles: 0 });
    setHandler(() => ({ rows: [variants[3]] }));
    const fourth = await db.getUserById("user-1");
    expect(fourth).toMatchObject({ timerPlaySound: 1, timerVibrate: 1, timerFlash: 1, showMuscleBubbles: 1 });

    setHandler(() => ({ rows: [] }));
    expect(await db.getUserByFriendCode("abc")).toBeNull();

    setHandler((sql) => (sql.startsWith("SELECT * FROM users WHERE id = ?") ? { rows: [userRec()] } : { changes: 1 }));
    await db.updateUserProfile("user-1", { timerSound: null as never });
    await db.updateUserProfile("user-1", { timerSound: "unknown" as never });
  });

  it("covers exercise summaries, list exercise mapping, pagination and weigh-ins", async () => {
    setHandler(() => ({
      rows: [
        {
          id: "ex-1",
          name: "Squat",
          category: "legs",
          target: "quads",
          equipment: "barbell",
          muscle_group: null,
          secondary_muscles: "[]",
          image: null,
          gif_url: null,
        },
      ],
    }));
    const exercises = await db.getExercises("user-1");
    expect(exercises[0]).toMatchObject({
      nameZh: null,
      nameEs: null,
      namePinyin: null,
      nameInitials: null,
      difficulty: 1,
      user_id: null,
    });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT e.id,")) {
        return {
          rows: [
            {
              id: "ex-1",
              name: "Squat",
              category: "legs",
              target: "quads",
              equipment: "barbell",
              image: null,
              gif_url: null,
              secondary_muscles: "[]",
              instructions: "{}",
              instruction_steps: "{}",
              position: 1,
            },
          ],
        };
      }
      return { rows: [] };
    });
    const list = await db.getWorkoutList("user-1", "list-1");
    expect(list?.exercises[0]).toMatchObject({
      nameZh: null,
      nameEs: null,
      namePinyin: null,
      nameInitials: null,
      restSecs: 60,
      restEnabled: true,
      rirEnabled: false,
      prescribedSets: null,
      prescribedReps: null,
      difficulty: 1,
    });

    setHandler((sql) => {
      if (sql.includes("LIMIT ? OFFSET ?")) return { results: undefined };
      if (sql.startsWith("SELECT COUNT(*)")) return { rows: [{ total: 2 }] };
      return { rows: [] };
    });
    const page = await db.listExercisesPage(null, { equipment: "barbell" });
    expect(page.items).toEqual([]);
    expect(page.hasMore).toBe(true);

    const weighRows = [
      { id: "w1", weight: 80, unit: "", logged_at: "2026-01-01T00:00:00.000Z" },
      { id: "w2", weight: 81, unit: undefined, logged_at: "2026-01-02T00:00:00.000Z" },
    ];
    setHandler(() => ({ rows: weighRows }));
    const weighIns = await db.listWeighIns("user-1");
    expect(weighIns.map((w) => w.unit)).toEqual(["kg", "kg"]);
    setHandler(() => ({ results: undefined }));
    expect(await db.listWeighIns("user-1")).toEqual([]);
  });

  it("covers session and set fallbacks", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) {
        return { rows: [sessionRec({ list_name: undefined, bodyweight_unit: undefined })] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) {
        return { results: undefined };
      }
      return { rows: [] };
    });
    const session = await db.getSession("sess-1");
    expect(session).toMatchObject({ listName: null, bodyweightUnit: "kg", sets: [] });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRec()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) {
        return { rows: [setRec({ effort_scale: "off" })] };
      }
      return { rows: [] };
    });
    const offSet = await db.getSession("sess-1");
    expect(offSet?.sets[0].effortScale).toBe("rir");

    setHandler((sql) => {
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec()] };
      }
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [] };
      return { rows: [] };
    });
    await expect(db.completeSession("user-1", "sess-1")).rejects.toMatchObject({ code: "EMPTY_SESSION" });

    setHandler((sql) => {
      if (sql.includes("SELECT s.* FROM workout_sessions s") && sql.includes("ORDER BY s.started_at DESC")) {
        return { rows: [sessionRec({ id: "s1" })] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id IN")) return { results: undefined };
      return { rows: [] };
    });
    const allSessions = await db.listAllSessionsForUser("user-1");
    expect(allSessions[0].sets).toEqual([]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE list_id = ?")) return { rows: [sessionRec({ id: "s1" })] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id IN")) return { results: undefined };
      return { rows: [] };
    });
    const listSessions = await db.listSessionsForList("user-1", "list-1");
    expect(listSessions?.[0].sets).toEqual([]);
  });

  it("covers completeSession incomplete, empty-set removal and zero-empty branches", async () => {
    const sessionHandler = (sets: unknown[], deleteChanges = 1) =>
      setHandler((sql) => {
        if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
          return { rows: [sessionRec()] };
        }
        if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRec()] };
        if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: sets };
        if (sql.startsWith("DELETE FROM workout_session_sets WHERE session_id = ? AND id IN")) return { changes: deleteChanges };
        if (sql.startsWith("UPDATE workout_sessions SET completed_at")) return { changes: 1 };
        return { rows: [] };
      });

    sessionHandler([setRec({ id: "bad", reps: null, weight: 50 })]);
    await expect(db.completeSession("user-1", "sess-1")).rejects.toMatchObject({
      code: "INCOMPLETE_SETS",
      message: "1 set needs reps before finishing",
    });

    sessionHandler([
      setRec({ id: "bad1", reps: null, weight: 50 }),
      setRec({ id: "bad2", reps: null, weight: 40 }),
    ]);
    await expect(db.completeSession("user-1", "sess-1")).rejects.toMatchObject({
      code: "INCOMPLETE_SETS",
      message: "2 sets need reps before finishing",
    });

    sessionHandler(
      [setRec({ id: "valid", reps: 8, weight: 50 }), setRec({ id: "empty", reps: null, weight: null })],
      0,
    );
    const removed = await db.completeSession("user-1", "sess-1");
    expect(removed?.removedEmptySets).toBe(1);

    sessionHandler([setRec({ id: "valid", reps: 8, weight: 50 })]);
    const clean = await db.completeSession("user-1", "sess-1");
    expect(clean?.removedEmptySets).toBe(0);

    let reads = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec()] };
      }
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) {
        reads += 1;
        return { rows: reads === 1 ? [sessionRec()] : [] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) {
        return { rows: [setRec({ id: "valid", reps: 8, weight: 50 })] };
      }
      if (sql.startsWith("UPDATE workout_sessions SET completed_at")) return { changes: 1 };
      return { rows: [] };
    });
    expect(await db.completeSession("user-1", "sess-1")).toBeNull();
  });

  it("covers updateSet defaults and deleteSessionsForList fallback", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec()] };
      }
      if (sql.startsWith("UPDATE workout_session_sets SET")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRec()] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    await db.updateSet("user-1", "sess-1", "set-1", undefined, undefined, "", undefined, undefined);
    const update = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_session_sets SET"));
    expect(update?.values).toEqual([null, null, "kg", "set-1", "sess-1"]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT id FROM workout_sessions WHERE list_id = ?")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.deleteSessionsForList("user-1", "list-1")).toEqual({ deleted: 0 });
  });

  it("covers exercise validation, media reference fallback and RIR eligibility", async () => {
    await expect(db.createExercise("user-1", { name: 42, category: "legs", target: "quads" } as never)).rejects.toThrow("required");
    await expect(db.createExercise("user-1", { name: "Squat", category: "legs", target: null } as never)).rejects.toThrow("required");

    setHandler((sql) => {
      if (sql.startsWith("INSERT INTO exercises")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM exercises WHERE id = ?")) {
        return { rows: [{ id: "ex-1", name: "Squat", category: "legs", target: "quads", equipment: "dumbbell", instructions: "{}", instruction_steps: "{}" }] };
      }
      return { rows: [] };
    });
    await db.createExercise("user-1", { name: "Squat", category: "legs", target: "quads", equipment: " dumbbell " } as never);
    const insert = fake.calls.find((c) => c.sql.startsWith("INSERT INTO exercises"));
    expect(insert?.values[4]).toBe("dumbbell");

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM exercises WHERE id = ?")) {
        return { rows: [{ id: "ex-1", user_id: "user-1", name: "Squat", category: "legs", target: "quads", equipment: "dumbbell", instructions: "{}", instruction_steps: "{}" }] };
      }
      if (sql.startsWith("UPDATE exercises SET")) return { changes: 1 };
      return { rows: [] };
    });
    await expect(db.updateExercise("user-1", "ex-1", { name: 42 } as never)).rejects.toThrow("name is required");
    await db.updateExercise("user-1", "ex-1", { instructions: 42 as never, instructionsLang: "fr" as never });
    const exUpdate = fake.calls.find((c) => c.sql.startsWith("UPDATE exercises SET"));
    expect(exUpdate).toBeDefined();

    setHandler((sql) => (sql.startsWith("SELECT COUNT") ? { rows: [] } : { changes: 1 }));
    await db.deleteGifMedia("user-1", "/api/media/media-1");
    expect(fake.calls.some((c) => c.sql.startsWith("DELETE FROM exercise_media"))).toBe(true);

    expect(db.rirEligibleExercise({ category: null, name: undefined })).toBe(true);
    expect(db.rirEligibleExercise({ category: "legs", name: null })).toBe(true);
  });

  it("covers friendship and PK read fallbacks", async () => {
    setHandler(() => ({ results: undefined }));
    expect(await db.listFriendships("user-1")).toEqual({ friends: [], incoming: [], outgoing: [] });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM friendships")) {
        return {
          rows: [{ id: "f1", requester_id: "user-1", addressee_id: "user-2", status: "accepted", created_at: "a", updated_at: "b" }],
        };
      }
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRec({ id: "user-2", name: "Bo", gender: null })] };
      return { rows: [] };
    });
    const snap = await db.listFriendships("user-1");
    expect(snap.friends[0].user.gender).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "waiting" })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", ready_at: "bad" }),
            pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo", ready_at: "2026-01-01T00:00:00.000Z" }),
          ],
        };
      }
      if (sql.startsWith("SELECT pp.*, e.name")) {
        return {
          rows: [
            { id: "p1", exercise_id: "ex-1", name: null, category: null, equipment: null, proposed_by: "user-2", status: "approved", created_at: "a" },
          ],
        };
      }
      return { rows: [] };
    });
    const promoted = await db.getPkMatch("user-1", "m1");
    expect(promoted?.status).toBe("active");
    expect(promoted?.exercises[0]).toMatchObject({ name: null, category: null, equipment: null });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "waiting" })] };
      if (sql.startsWith("SELECT p.*, u.name")) return { results: undefined };
      if (sql.startsWith("SELECT pp.*, e.name")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.getPkMatch("user-1", "m1")).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "active" })] };
      if (sql.startsWith("SELECT p.*, u.name")) return { results: undefined };
      if (sql.startsWith("SELECT pp.*, e.name")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.getPkMatch("user-1", "m1")).toBeNull();

    setHandler(() => ({ results: undefined }));
    expect(await db.listPkMatches("user-1")).toEqual([]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT m.id FROM pk_matches m")) return { results: [{ id: "m1" }] };
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id IN")) return { results: undefined };
      if (sql.startsWith("SELECT p.*, u.name")) return { results: undefined };
      if (sql.startsWith("SELECT pp.*, e.name")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.listPkMatches("user-1")).toEqual([]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT m.id FROM pk_matches m")) return { results: [{ id: "m1" }] };
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id IN")) return { rows: [pkMatchRec({ id: "m1", status: "active" })] };
      if (sql.startsWith("SELECT p.*, u.name")) return { results: undefined };
      if (sql.startsWith("SELECT pp.*, e.name")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.listPkMatches("user-1")).toEqual([]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT id, status FROM pk_matches")) return { rows: [{ id: "m1", status: "finished" }] };
      if (sql.startsWith("SELECT user_id FROM pk_participants")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.deletePkMatchForUser("user-1", "m1")).toBeNull();
  });

  it("covers PK respond, ready and create-session fallbacks", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ creator_id: "user-2", status: "planning" })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", status: "planning" }),
            pkParticipantRec({ user_id: "user-2", role: "opponent", status: "planning", user_name: "Bo" }),
          ],
        };
      }
      if (sql.startsWith("SELECT * FROM pk_exercise_proposals WHERE id = ?")) {
        return { rows: [{ id: "p1", match_id: "m1", exercise_id: "ex-1", proposed_by: "user-2", status: "pending", created_at: "a" }] };
      }
      if (sql.startsWith("UPDATE pk_exercise_proposals SET status")) return { changes: 1 };
      if (sql.startsWith("SELECT pp.*, e.name")) return { rows: [] };
      return { rows: [] };
    });
    await db.respondPkExercise("user-1", "m1", "p1", false);
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE pk_exercise_proposals SET status"))?.values[0]).toBe("rejected");

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "planning" })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", status: "planning" }),
            pkParticipantRec({ user_id: "user-2", role: "opponent", status: "planning", user_name: "Bo" }),
          ],
        };
      }
      if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { results: undefined };
      if (sql.startsWith("SELECT pp.*, e.name")) return { rows: [] };
      return { rows: [] };
    });
    await expect(db.readyPkMatch("user-1", "m1")).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });

    let listId = "";
    let listName = "";
    let sessionId = "";
    const creationHandler = (sql: string, values: unknown[]) => {
      if (sql.startsWith("UPDATE workout_lists SET is_pk = 1")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) return { rows: [] };
      if (sql.startsWith("INSERT INTO workout_lists")) {
        listId = String(values[0]);
        listName = String(values[1]);
        return { changes: 1 };
      }
      if (sql.startsWith("INSERT INTO workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) {
        return { rows: [listRec({ id: listId, name: listName, is_pk: 1 })] };
      }
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      if (sql.startsWith("SELECT bodyweight, bodyweight_unit FROM users")) return { rows: [] };
      if (sql.startsWith("INSERT INTO workout_sessions")) {
        sessionId = String(values[0]);
        return { changes: 1 };
      }
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec({ id: sessionId, list_name: listName })] };
      }
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    };

    setHandler(creationHandler);
    const made = await db.createPkSession("user-1", "m1", ["ex-1"], null);
    expect(made.list?.name).toBe("PK with opponent");

    let matchReads = 0;
    setHandler((sql, values) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) {
        matchReads += 1;
        return { rows: [pkMatchRec({ status: matchReads === 1 ? "planning" : "active" })] };
      }
      if (sql.startsWith("SELECT p.*, u.name")) {
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", status: "planning" }),
            pkParticipantRec({
              user_id: "user-2",
              role: "opponent",
              status: "ready",
              user_name: null,
              user_email: "other@example.com",
              ready_at: "2026-01-01T00:00:00.000Z",
              session_id: null,
            }),
          ],
        };
      }
      if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals")) return { rows: [{ exercise_id: "ex-1" }] };
      if (sql.startsWith("SELECT pp.*, e.name")) return { rows: [] };
      return creationHandler(sql, values);
    });
    const ready = await db.readyPkMatch("user-1", "m1");
    expect(ready.list?.name).toBe("PK with other@example.com");
    expect(ready.match.status).toBe("active");
  });

  it("covers finishPkMatch participants, approved rows, exercise results and null session branches", async () => {
    let participantQueries = 0;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "active", result: null })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        participantQueries += 1;
        if (participantQueries === 1) {
          return { rows: [pkParticipantRec({ user_id: "user-1", session_id: "s1" }), pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo" })] };
        }
        return { results: undefined };
      }
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec({ id: "s1", completed_at: "2026-01-01T01:00:00.000Z" })] };
      }
      return { rows: [] };
    });
    expect(await db.finishPkMatch("user-1", "m1", "s1")).toBeNull();

    let secondRead = false;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "active", result: null })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        if (!secondRead) {
          secondRead = true;
          return { rows: [pkParticipantRec({ user_id: "user-1", session_id: "s1" }), pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo" })] };
        }
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", session_id: "s1", finished_at: "2026-01-01T01:00:00.000Z" }),
            pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo", finished_at: "2026-01-01T01:00:00.000Z", session_id: null }),
          ],
        };
      }
      if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals WHERE match_id")) return { results: undefined };
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec({ id: "s1", completed_at: "2026-01-01T01:00:00.000Z" })] };
      }
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRec({ id: "s1", completed_at: "2026-01-01T01:00:00.000Z" })] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    const finishedNoApproved = await db.finishPkMatch("user-1", "m1", "s1");
    expect(finishedNoApproved).not.toBeNull();

    let secondApprovedRead = false;
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM pk_matches WHERE id = ?")) return { rows: [pkMatchRec({ status: "active", result: null })] };
      if (sql.startsWith("SELECT p.*, u.name")) {
        if (!secondApprovedRead) {
          secondApprovedRead = true;
          return { rows: [pkParticipantRec({ user_id: "user-1", session_id: "s1" }), pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo" })] };
        }
        return {
          rows: [
            pkParticipantRec({ user_id: "user-1", session_id: "s1", finished_at: "2026-01-01T01:00:00.000Z" }),
            pkParticipantRec({ user_id: "user-2", role: "opponent", user_name: "Bo", finished_at: "2026-01-01T01:00:00.000Z", session_id: null }),
          ],
        };
      }
      if (sql.startsWith("SELECT exercise_id FROM pk_exercise_proposals WHERE match_id")) return { rows: [{ exercise_id: "ex-1" }] };
      if (sql.startsWith("SELECT id, name, category, equipment FROM exercises WHERE id IN")) return { results: undefined };
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec({ id: "s1", completed_at: "2026-01-01T01:00:00.000Z" })] };
      }
      if (sql.startsWith("SELECT * FROM workout_sessions WHERE id = ?")) return { rows: [sessionRec({ id: "s1", completed_at: "2026-01-01T01:00:00.000Z" })] };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    const finishedWithApproved = await db.finishPkMatch("user-1", "m1", "s1");
    expect(finishedWithApproved).not.toBeNull();
  });

  it("covers throw validation, fallbacks and cold points paths", async () => {
    await expect(db.createThrow("user-1", { toUserId: "user-2", type: undefined as never, count: 1 })).rejects.toMatchObject({
      code: "PK_BAD_REQUEST",
    });

    let savedThrowId = "";
    let savedThrowValues: unknown[] | null = null;
    const throwHandler = (opts: { participantResults?: unknown[]; fromRow?: unknown; sourceRow?: unknown } = {}) =>
      setHandler((sql, values) => {
        if (sql.startsWith("SELECT * FROM users WHERE id = ?")) {
          const id = String(values[0]);
          if (id === "user-2") return { rows: [userRec({ id: "user-2", name: "Bo" })] };
          return { rows: opts.fromRow ? [opts.fromRow] : [] };
        }
        if (sql.startsWith("SELECT id FROM friendships")) return { rows: [{ id: "f1" }] };
        if (sql.startsWith("SELECT user_id FROM pk_participants")) {
          return "participantResults" in opts ? { results: opts.participantResults } : { rows: [] };
        }
        if (sql.startsWith("UPDATE user_throw_items SET count")) return { changes: 1 };
        if (sql.startsWith("INSERT INTO throws")) {
          savedThrowId = String(values[0]);
          savedThrowValues = values;
          return { changes: 1 };
        }
        if (sql.startsWith("SELECT * FROM throws WHERE id = ?")) {
          return {
            rows: [
              opts.sourceRow ?? {
                id: savedThrowId,
                from_user_id: "user-1",
                to_user_id: "user-2",
                from_name: savedThrowValues?.[3] ?? null,
                type: "egg",
                count: 1,
                source: savedThrowValues?.[6] ?? null,
                match_id: savedThrowValues?.[7] ?? null,
                created_at: "2026-01-01T00:00:00.000Z",
                played_at: null,
              },
            ],
          };
        }
        return { rows: [] };
      });

    throwHandler({ participantResults: undefined });
    await expect(
      db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1, matchId: "m1" }),
    ).rejects.toMatchObject({ code: "PK_BAD_REQUEST" });

    throwHandler({ participantResults: [{ user_id: "user-1" }, { user_id: "user-2" }], fromRow: userRec({ name: null, email: "me@example.com" }) });
    const thrown = await db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1, matchId: "m1", source: "   " });
    expect(thrown.fromName).toBe("me@example.com");
    expect(thrown.source).toBeNull();

    throwHandler({ fromRow: null });
    const fromMissing = await db.createThrow("user-1", { toUserId: "user-2", type: "egg", count: 1 });
    expect(fromMissing.fromName).toBeNull();
    expect(fromMissing.matchId).toBeNull();

    setHandler(() => ({ results: undefined }));
    expect(await db.listThrowInbox("user-1")).toEqual([]);

    setHandler(() => ({ results: undefined }));
    const items = await db.listThrowItems("user-1");
    expect(items.egg).toBe(0);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts WHERE user_id = ?")) {
        return { rows: [{ user_id: "user-1", balance: null, last_visit_on: "2000-01-01", last_session_on: null }] };
      }
      if (sql.startsWith("SELECT type, count FROM user_throw_items")) return { rows: [] };
      return { changes: 1 };
    });
    const state = await db.getPointsState("user-1");
    expect(state.balance).toBeGreaterThan(0);

    await expect(db.redeemShopItem("user-1", null)).rejects.toMatchObject({ code: "SHOP_BAD_ITEM" });

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts WHERE user_id = ?")) {
        return { rows: [{ user_id: "user-1", balance: null, last_visit_on: "2000-01-01", last_session_on: null }] };
      }
      return { rows: [] };
    });
    await expect(db.redeemShopItem("user-1", "egg")).rejects.toMatchObject({ code: "SHOP_NOT_ENOUGH_POINTS" });

    setHandler(() => ({ results: undefined }));
    expect(await db.listReportUsers()).toEqual([]);

    setHandler(() => ({
      rows: [
        { exercise_id: "ex-1", reps: 1, weight: 100, weight_unit: "kg" },
        { exercise_id: "ex-1", reps: 1, weight: 90, weight_unit: "kg" },
        { exercise_id: "ex-2", reps: 1, weight: 100, weight_unit: "lbs" },
      ],
    }));
    const best = await db.previousBestByExercise("user-1", "s0");
    expect(best.get("ex-1")).toBe(100);
    expect(best.get("ex-2")).toBeCloseTo(45.359237, 3);
    setHandler(() => ({ results: undefined }));
    expect((await db.previousBestByExercise("user-1", "s0")).size).toBe(0);
  });

  it("covers awardSessionPoints fallbacks and early return", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts WHERE user_id = ?")) {
        return { rows: [{ user_id: "user-1", balance: null, last_visit_on: "2000-01-01", last_session_on: null }] };
      }
      if (sql.includes("FROM workout_session_sets s")) return { rows: [] };
      return { changes: 1 };
    });
    const award = await db.awardSessionPoints("user-1", "sess-1", [
      setRec({ exercise_id: undefined, reps: 5, weight: 50 }),
      setRec({ exercise_id: "ex-1", reps: 1, weight: 100 }),
      setRec({ exercise_id: "ex-1", reps: 1, weight: 90 }),
    ] as never);
    expect(award.earned).toBeGreaterThan(0);
    expect(award.balance).toBe(award.earned);

    const today = new Date().toISOString().slice(0, 10);
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM point_accounts WHERE user_id = ?")) {
        return { rows: [{ user_id: "user-1", balance: null, last_visit_on: today, last_session_on: today }] };
      }
      if (sql.includes("FROM workout_session_sets s")) {
        return { rows: [{ exercise_id: "ex-1", reps: 1, weight: 100, weight_unit: "kg" }] };
      }
      return { changes: 1 };
    });
    const early = await db.awardSessionPoints("user-1", "sess-1", [
      setRec({ exercise_id: "ex-1", reps: 1, weight: 50 }),
    ] as never);
    expect(early).toEqual({ earned: 0, records: 0, balance: 0 });
  });

  it("covers workout list name, seed, prescription, reorder and settings fallbacks", async () => {
    setHandler((sql) => {
      if (sql.startsWith("UPDATE workout_lists SET is_pk = 1")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_lists WHERE user_id = ? AND LOWER(name)")) return { rows: [] };
      if (sql.startsWith("INSERT INTO workout_lists")) return { changes: 1 };
      if (sql.startsWith("INSERT INTO workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    const nonString = await db.createWorkoutList("user-1", 42, null);
    expect(nonString?.id).toBe("list-1");
    await db.createWorkoutList("user-1", "Plan", null, [{ exerciseId: "ex-1" }] as never);
    expect(fake.calls.some((c) => c.sql.startsWith("INSERT INTO workout_list_exercises"))).toBe(true);

    await expect(db.renameWorkoutList("user-1", "list-1", 42 as never)).rejects.toThrow("name is required");

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT id FROM exercises")) return { rows: [{ id: "ex-1" }] };
      if (sql.startsWith("INSERT INTO workout_list_exercises")) return { changes: 1 };
      if (sql.startsWith("UPDATE workout_list_exercises SET prescribed_sets")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    await db.addExerciseToList("user-1", "list-1", "ex-1", null);
    const insertBinds = fake.calls.find((c) => c.sql.startsWith("INSERT INTO workout_list_exercises"));
    expect(insertBinds?.values.slice(3, 6)).toEqual([null, null, null]);
    await db.addExerciseToList("user-1", "list-1", "ex-1", { prescribedSets: 3 } as never);
    await db.addExerciseToList("user-1", "list-1", "ex-1", { prescribedReps: "8" } as never);
    const rxUpdates = fake.calls.filter((c) => c.sql.startsWith("UPDATE workout_list_exercises SET prescribed_sets"));
    expect(rxUpdates).toHaveLength(2);
    expect(rxUpdates[0].values.slice(0, 2)).toEqual([3, null]);
    expect(rxUpdates[1].values.slice(0, 2)).toEqual([null, "8"]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT exercise_id FROM workout_list_exercises")) return { results: undefined };
      return { rows: [] };
    });
    expect(await db.reorderListExercises("user-1", "list-1", ["ex-1"])).toBeNull();

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM workout_lists WHERE id = ? AND user_id = ?")) return { rows: [listRec()] };
      if (sql.startsWith("SELECT list_id FROM workout_list_exercises")) return { rows: [{ list_id: "list-1" }] };
      if (sql.startsWith("UPDATE workout_list_exercises SET")) return { changes: 1 };
      if (sql.startsWith("SELECT e.id,")) return { rows: [] };
      return { rows: [] };
    });
    await db.updateExerciseSettings("user-1", "list-1", "ex-1", { restEnabled: false, rirEnabled: false });
    const settingsUpdate = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_list_exercises SET rest_enabled"));
    expect(settingsUpdate?.values).toEqual([0, 0, "list-1", "ex-1"]);
    expect(fake.calls.some((c) => c.sql.startsWith("SELECT category, name FROM exercises"))).toBe(false);

    fake.calls = [];
    await db.updateExerciseSettings("user-1", "list-1", "ex-1", { restEnabled: true });
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE workout_list_exercises SET rest_enabled"))?.values).toEqual([1, "list-1", "ex-1"]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT s.* FROM workout_sessions s JOIN workout_lists l ON l.id = s.list_id WHERE s.id = ? AND l.user_id = ?")) {
        return { rows: [sessionRec()] };
      }
      if (sql.startsWith("UPDATE workout_sessions SET bodyweight")) return { changes: 1 };
      if (sql.startsWith("SELECT * FROM workout_session_sets WHERE session_id = ?")) return { rows: [] };
      return { rows: [] };
    });
    await db.updateSessionBodyweight("user-1", "sess-1", null, "lbs");
    const bwUpdate = fake.calls.find((c) => c.sql.startsWith("UPDATE workout_sessions SET bodyweight"));
    expect(bwUpdate?.values).toEqual([null, "lbs", "sess-1"]);
  });

  it("covers profile updates, timer flags and resetDemoData fallback", async () => {
    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRec()] };
      return { changes: 1 };
    });
    await db.updateUserProfile("user-1", { bodyweight: null });
    const call = fake.calls.find((c) => c.sql.startsWith("UPDATE users SET bodyweight = ? WHERE id = ?"));
    expect(call?.values).toEqual([null, "user-1"]);

    fake.calls = [];
    await db.updateUserProfile("user-1", { bodyweightUnit: "stone" as never });
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE users SET bodyweight"))).toBe(false);

    await db.updateUserProfile("user-1", { unit: "kg" });
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET unit = ? WHERE id = ?")?.values).toEqual(["kg", "user-1"]);

    await db.updateUserProfile("user-1", { name: null });
    expect(fake.calls.find((c) => c.sql === "UPDATE users SET name = ? WHERE id = ?")?.values).toEqual([null, "user-1"]);

    expect(await db.updateUserProfile("user-1", { email: 42 as never })).toBeNull();

    fake.calls = [];
    const same = await db.updateUserProfile("user-1", { email: "ME@EXAMPLE.COM" });
    expect(same).not.toBeNull();
    expect(fake.calls.some((c) => c.sql.startsWith("UPDATE users SET email"))).toBe(false);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRec({ email: null })] };
      if (sql.startsWith("SELECT id FROM users WHERE email = ?")) return { rows: [] };
      return { changes: 1 };
    });
    await db.updateUserProfile("user-1", { email: "new@example.com" });
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE users SET email"))?.values).toEqual(["new@example.com", "user-1"]);

    setHandler((sql) => {
      if (sql.startsWith("SELECT * FROM users WHERE id = ?")) return { rows: [userRec()] };
      return { changes: 1 };
    });
    await db.updateUserProfile("user-1", { timerPlaySound: false });
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE users SET timer_sound_on = ? WHERE id = ?"))?.values).toEqual([0, "user-1"]);

    fake.calls = [];
    await db.updateUserProfile("user-1", { timerVibrate: true, timerFlash: false });
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE users SET timer_vibrate = ?, timer_flash = ?"))?.values).toEqual([1, 0, "user-1"]);

    fake.calls = [];
    await db.updateUserProfile("user-1", { showMuscleBubbles: true });
    expect(fake.calls.find((c) => c.sql.startsWith("UPDATE users SET show_muscle_bubbles"))?.values).toEqual([1, "user-1"]);

    setHandler(() => ({ changes: 0 }));
    expect(await db.resetDemoData()).toEqual({ deletedUsers: 0 });
  });
});
