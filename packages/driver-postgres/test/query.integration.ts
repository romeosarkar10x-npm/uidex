import { expect, test } from "vitest";
import { DatabaseClient } from "@uidex-kit/client";
import { attachDispatcher } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { postgresDriver } from "../src/index.js";
import { startPostgres } from "./fixture.js";

test("executes, pages, cancels and releases queries over the public RPC contract", async ({ onTestFinished }) => {
    const db = await startPostgres();
    onTestFinished(() => db.close());
    const [channel, server] = createMemoryTransport();
    attachDispatcher(
        server,
        new Map([["demo", { readOnly: postgresDriver(db.reader), readWrite: postgresDriver(db.writer) }]]),
    );
    const client = new DatabaseClient(channel);
    onTestFinished(() => {
        client.dispose();
    });
    (await client.initialize())._unsafeUnwrap();
    const openReader = async () => (await client.request("connection.open", { profile: "demo" }))._unsafeUnwrap();
    const reader = await openReader();
    expect(reader.capabilities.databaseTiming).toBe(true);
    let { connectionId } = reader;
    async function execute(sql: string) {
        return (await client.request("query.execute", { connectionId, sql }))._unsafeUnwrap();
    }
    async function fetch(sql: string) {
        return client.request("query.fetch", { connectionId, ...(await execute(sql)) });
    }
    expect((await fetch("SELECT missing_column"))._unsafeUnwrapErr()).toMatchObject({
        kind: "database",
        position: 8,
        sqlState: "42703",
    });
    expect(
        (
            await client.request("query.execute", { connectionId, sql: "SELECT 'λ😀'; SELEC 2", script: true })
        )._unsafeUnwrapErr(),
    ).toMatchObject({ kind: "invalidParams", position: 14 });
    const verbatim = "/* keep this text */ SELECT current_query() AS sql;";
    expect((await fetch(verbatim))._unsafeUnwrap().rows).toEqual([[verbatim]]);
    const timed = (await fetch("SELECT pg_sleep(0.05)"))._unsafeUnwrap();
    expect(timed.databaseMs).toBeGreaterThanOrEqual(50);
    await db.pool.query("ALTER ROLE uidex_reader SET track_activities = off");
    const untracked = (await fetch("SELECT 42"))._unsafeUnwrap();
    expect(untracked.rows).toEqual([[42]]);
    expect(untracked.databaseMs).toBeUndefined();
    const disabled = await openReader();
    expect(disabled.capabilities.databaseTiming).toBe(false);
    connectionId = disabled.connectionId;
    await db.pool.query("ALTER ROLE uidex_reader RESET track_activities");
    expect((await fetch("SELECT 42"))._unsafeUnwrap().databaseMs).toBeUndefined();
    connectionId = (await openReader()).connectionId;
    const select = "SELECT id, title FROM demo.books ORDER BY id";
    expect((await fetch(select))._unsafeUnwrap().rows).toHaveLength(2);
    expect(
        (
            await client.request("query.execute", { connectionId, sql: "UPDATE demo.books SET title='forbidden'" })
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
    expect(
        (await fetch("WITH changed AS (DELETE FROM demo.books RETURNING *) SELECT * FROM changed"))._unsafeUnwrapErr()
            .kind,
    ).toBe("permission");
    expect(
        (await client.request("query.execute", { connectionId, sql: "SET TRANSACTION READ WRITE" }))._unsafeUnwrapErr()
            .kind,
    ).toBe("permission");
    expect(
        (await client.request("query.execute", { connectionId, sql: "SELECT 1; SELECT 2" }))._unsafeUnwrapErr().kind,
    ).toBe("invalidParams");
    expect(
        (
            await client.request("query.execute", { connectionId, sql: "CREATE TABLE demo.forbidden(id int)" })
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
    expect((await db.pool.query("SELECT title FROM demo.books WHERE id=1")).rows).toEqual([
        { title: "A Wizard of Earthsea" },
    ]);
    const id = await execute("SELECT i AS x,i AS x FROM generate_series(1,3) i");
    const first = (await client.request("query.fetch", { connectionId, ...id, limit: 2 }))._unsafeUnwrap();
    expect(first.columns.map((c) => c.name)).toEqual(["x", "x"]);
    expect(first.rows).toEqual([
        [1, 1],
        [2, 2],
    ]);
    expect((await client.request("query.fetch", { connectionId, ...id, limit: 2 }))._unsafeUnwrap()).toMatchObject({
        rows: [[3, 3]],
        done: true,
    });
    expect(
        (
            await fetch(
                "SELECT 9007199254740993::bigint, 9007199254740993.100::numeric, '2024-01-01 00:00:00.123456'::timestamp, decode('abcd','hex'), NULL, 'NULL'",
            )
        )._unsafeUnwrap().rows[0],
    ).toEqual([
        { type: "bigint", value: "9007199254740993" },
        { type: "decimal", value: "9007199254740993.100" },
        { type: "timestamp", value: "2024-01-01 00:00:00.123456" },
        { type: "binary", value: "\\xabcd" },
        null,
        "NULL",
    ]);
    expect((await fetch("SELECT id FROM demo.books WHERE false"))._unsafeUnwrap()).toMatchObject({
        rows: [],
        done: true,
        columns: [{ name: "id" }],
    });
    expect((await fetch("SELECT repeat('x',1100000)"))._unsafeUnwrapErr().kind).toBe("database");
    const long = await execute("SELECT pg_sleep(30)");
    const fetching = client.request("query.fetch", { connectionId, ...long });
    expect((await client.request("query.cancel", { connectionId, ...long })).isOk()).toBe(true);
    expect((await fetching)._unsafeUnwrapErr().kind).toBe("cancellation");
    ({ connectionId } = (
        await client.request("connection.open", { profile: "demo", mode: "readWrite" })
    )._unsafeUnwrap());
    expect((await fetch(select))._unsafeUnwrap().rows).toHaveLength(2);
    const locker = await db.pool.connect();
    try {
        await locker.query("BEGIN");
        await locker.query("SELECT id FROM demo.books WHERE id=1 FOR UPDATE");
        expect(
            (await fetch("SELECT id FROM demo.books WHERE id=1 FOR UPDATE NOWAIT"))._unsafeUnwrapErr(),
        ).toMatchObject({
            kind: "database",
            sqlState: "55P03",
        });
    } finally {
        await locker.query("ROLLBACK");
        locker.release();
    }
    expect((await fetch("UPDATE demo.books SET title=title || '!' WHERE id=1"))._unsafeUnwrap()).toMatchObject({
        affectedRows: 1,
        done: true,
        rows: [],
    });
    expect(
        (await fetch("UPDATE demo.books SET title=title || '!' WHERE id=1 RETURNING title"))._unsafeUnwrap(),
    ).toMatchObject({ affectedRows: 1, done: true, rows: [["A Wizard of Earthsea!!"]] });
    expect((await db.pool.query("SELECT title FROM demo.books WHERE id=1")).rows).toEqual([
        { title: "A Wizard of Earthsea!!" },
    ]);
    // The write commits and its PostgreSQL session ends before the first page is shown.
    const inserted = await execute(
        "INSERT INTO demo.books VALUES (3, 'three'), (4, 'four') RETURNING id, pg_backend_pid()",
    );
    const partial = (await client.request("query.fetch", { connectionId, ...inserted, limit: 1 }))._unsafeUnwrap();
    expect(partial.done).toBe(false);
    const writerPid = partial.rows[0]?.[1];
    expect((await db.pool.query("SELECT 1 FROM pg_stat_activity WHERE pid=$1", [writerPid])).rowCount).toBe(0);
    expect((await db.pool.query("SELECT id FROM demo.books WHERE id IN (3,4)")).rowCount).toBe(2);
    (await client.request("query.close", { connectionId, ...inserted }))._unsafeUnwrap();
    expect((await db.pool.query("SELECT id FROM demo.books WHERE id IN (3,4) ORDER BY id")).rows).toEqual([
        { id: 3 },
        { id: 4 },
    ]);

    // Cross the spool threshold and page-byte boundary with multibyte text.
    const large = await execute("SELECT i, repeat('λ', 300000) FROM generate_series(1, 3) i ORDER BY i");
    for (let i = 1; i <= 3; i++) {
        const page = (await client.request("query.fetch", { connectionId, ...large }))._unsafeUnwrap();
        expect(page.rows).toEqual([[i, "λ".repeat(300000)]]);
        expect(page.done).toBe(i === 3);
    }
    async function script(sql: string) {
        const handle = (await client.request("query.execute", { connectionId, sql, script: true }))._unsafeUnwrap();
        return client.request("query.scriptResult", { connectionId, ...handle });
    }
    expect((await script("SELECT '😀'; SELECT missing_column;"))._unsafeUnwrapErr()).toMatchObject({
        position: 20,
        rolledBack: true,
        sqlState: "42703",
    });
    expect(
        (
            await client.request("query.execute", { connectionId, sql: "CREATE TABLE demo.forbidden(id int)" })
        )._unsafeUnwrapErr(),
    ).toMatchObject({ kind: "permission", message: "Only queries and data changes are supported" });
    expect((await db.pool.query("SELECT to_regclass('demo.forbidden') AS relation")).rows).toEqual([
        { relation: null },
    ]);
    const before = async () => (await db.pool.query<{ title: string }>("SELECT title FROM demo.books WHERE id=1")).rows;
    const original = await before();
    const write = "UPDATE demo.books SET title='atomic' WHERE id=1";
    const failure = (await script(write + "; SELECT 1/0"))._unsafeUnwrapErr();
    expect(failure.kind).toBe("database");
    expect(failure.sqlState).toBe("22012");
    expect(failure.message).toContain("Statement 2");
    expect(failure.rolledBack).toBe(true);
    expect(await before()).toEqual(original);
    const cancel = (
        await client.request("query.execute", { connectionId, sql: write + "; SELECT pg_sleep(30)", script: true })
    )._unsafeUnwrap();
    const waiting = client.request("query.scriptResult", { connectionId, ...cancel });
    await expect
        .poll(
            async () =>
                (
                    await db.pool.query(
                        "SELECT 1 FROM pg_stat_activity WHERE usename='uidex_writer' AND wait_event='PgSleep'",
                    )
                ).rowCount,
        )
        .toBe(1);
    (await client.request("query.cancel", { connectionId, ...cancel }))._unsafeUnwrap();
    expect((await waiting)._unsafeUnwrapErr().kind).toBe("cancellation");
    expect(await before()).toEqual(original);
    const result = (
        await script(
            "SELECT '😀;λ'; /* ; */ " +
                write +
                "; SELECT title FROM demo.books WHERE id=1; SELECT i FROM generate_series(1,2400) i;",
        )
    )._unsafeUnwrap();
    expect(result.map((s) => [s.command, s.rowCount, s.truncated])).toEqual([
        ["SELECT", 1, false],
        ["UPDATE", 1, false],
        ["SELECT", 1, false],
        ["SELECT", 2400, true],
    ]);
    expect(result[0]?.rows).toEqual([["😀;λ"]]);
    expect(result[2]?.rows).toEqual([["atomic"]]);
    expect(result[3]?.rows).toHaveLength(500);
    expect(await before()).toEqual([{ title: "atomic" }]);
    expect((await script(" ; /* empty */ ;;"))._unsafeUnwrap()).toEqual([]);
    expect(
        (
            await client.request("query.execute", { connectionId, script: true, sql: write + "; COMMIT" })
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
    ({ connectionId } = (await client.request("connection.open", { profile: "demo" }))._unsafeUnwrap());
    expect(
        (
            await client.request("query.execute", { connectionId, script: true, sql: "SELECT 1; " + write })
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
    expect(
        (
            await script("SELECT 1; WITH changed AS (DELETE FROM demo.books RETURNING *) SELECT * FROM changed")
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
    const open = await execute("SELECT * FROM generate_series(1,10000)");
    (await client.request("query.close", { connectionId, ...open }))._unsafeUnwrap();
    await execute("SELECT pg_sleep(30)");
    client.dispose();
    await expect
        .poll(async () => (await db.pool.query("SELECT 1 FROM pg_stat_activity WHERE usename LIKE 'uidex_%'")).rowCount)
        .toBe(0);
}, 90_000);

test("Full SQL keeps a backend across runs and leaves transaction boundaries to the user", async ({
    onTestFinished,
}) => {
    const db = await startPostgres();
    onTestFinished(() => db.close());
    await db.pool.query("GRANT CREATE ON SCHEMA demo TO uidex_writer");
    const connection = (await postgresDriver(db.writer).connect("fullSql"))._unsafeUnwrap();
    onTestFinished(() => connection.close());
    async function run(sql: string) {
        const { queryId } = (await connection.execute(sql))._unsafeUnwrap();
        return (await connection.fetch(queryId, 100))._unsafeUnwrap();
    }
    async function script(sql: string) {
        const { queryId } = (await connection.execute(sql, true))._unsafeUnwrap();
        if (!connection.scriptResult) throw new Error("Missing script support");
        return connection.scriptResult(queryId);
    }
    const results = (
        await script(
            "CREATE TABLE demo.notes(id int); CREATE INDEX ON demo.notes(id); VACUUM demo.notes; PREPARE find_note(int) AS SELECT id FROM demo.notes WHERE id=$1;",
        )
    )._unsafeUnwrap();
    expect(results.map((r) => r.command)).toEqual(["CREATE", "CREATE", "VACUUM", "PREPARE"]);
    await run("BEGIN");
    await run("SET LOCAL enable_seqscan = off");
    expect((await run("SHOW enable_seqscan")).rows).toEqual([["off"]]);
    await run("INSERT INTO demo.notes VALUES (42)");
    expect((await run("EXECUTE find_note(42)")).rows).toEqual([[42]]);
    await run("ROLLBACK");
    expect((await run("EXECUTE find_note(42)")).rows).toEqual([]);
    const failed = (
        await script("INSERT INTO demo.notes VALUES (3); SELECT 1/0; DELETE FROM demo.notes;")
    )._unsafeUnwrapErr();
    expect(failed.message).toContain("Statement 2");
    expect(failed.rolledBack).toBeUndefined();
    expect((await db.pool.query("SELECT id FROM demo.notes")).rows).toEqual([{ id: 3 }]);
    (await script("BEGIN; INSERT INTO demo.notes VALUES (4); COMMIT;"))._unsafeUnwrap();
    (await script("BEGIN; SELECT 1/0;"))._unsafeUnwrapErr();
    expect((await script("SELECT 1"))._unsafeUnwrapErr().sqlState).toBe("25P02");
    await run("ROLLBACK");
    expect((await run("EXECUTE find_note(4)")).rows).toEqual([[4]]);
    const denied = (await script("SELECT * FROM hidden.private_notes"))._unsafeUnwrapErr();
    expect(denied).toMatchObject({ kind: "permission", sqlState: "42501" });
    const { queryId } = (await connection.execute("SELECT pg_sleep(30)"))._unsafeUnwrap();
    const waiting = connection.fetch(queryId, 1);
    await expect
        .poll(
            async () =>
                (
                    await db.pool.query(
                        "SELECT 1 FROM pg_stat_activity WHERE usename='uidex_writer' AND wait_event='PgSleep'",
                    )
                ).rowCount,
        )
        .toBe(1);
    (await connection.closeQuery(queryId, true))._unsafeUnwrap();
    expect((await waiting)._unsafeUnwrapErr()).toMatchObject({ kind: "cancellation", sqlState: "57014" });
    expect((await run("EXECUTE find_note(4)")).rows).toEqual([[4]]);
    await run("BEGIN");
    await run("DELETE FROM demo.notes");
    await connection.close();
    expect((await db.pool.query("SELECT id FROM demo.notes ORDER BY id")).rows).toEqual([{ id: 3 }, { id: 4 }]);
}, 90_000);
