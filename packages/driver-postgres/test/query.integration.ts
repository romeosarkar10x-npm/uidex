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
    let { connectionId } = (await client.request("connection.open", { profile: "demo" }))._unsafeUnwrap();
    async function execute(sql: string) {
        return (await client.request("query.execute", { connectionId, sql }))._unsafeUnwrap();
    }
    async function fetch(sql: string) {
        return client.request("query.fetch", { connectionId, ...(await execute(sql)) });
    }
    expect((await fetch("SELECT missing_column"))._unsafeUnwrapErr()).toMatchObject({ kind: "database", position: 8 });
    expect(
        (
            await client.request("query.execute", { connectionId, sql: "SELECT 'λ😀'; SELEC 2", script: true })
        )._unsafeUnwrapErr(),
    ).toMatchObject({ kind: "invalidParams", position: 14 });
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
    async function script(sql: string) {
        const handle = (await client.request("query.execute", { connectionId, sql, script: true }))._unsafeUnwrap();
        return client.request("query.scriptResult", { connectionId, ...handle });
    }
    expect((await script("SELECT '😀'; SELECT missing_column;"))._unsafeUnwrapErr()).toMatchObject({
        position: 20,
        rolledBack: true,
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
