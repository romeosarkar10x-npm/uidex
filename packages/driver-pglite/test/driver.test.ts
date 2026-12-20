import { PGlite } from "@electric-sql/pglite";
import { DatabaseClient } from "@uidex-kit/client";
import { attachDispatcher } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { expect, test } from "vitest";
import { pgliteDriver } from "../src/index.js";

test("PGlite enforces SQL policy and exposes catalog, diagnostics and paged results over RPC", async ({
    onTestFinished,
}) => {
    const db = await PGlite.create();
    await db.exec("CREATE TABLE items(id int PRIMARY KEY); INSERT INTO items VALUES (1);");
    const driver = pgliteDriver(db);
    const [channel, server] = createMemoryTransport();
    const close = attachDispatcher(server, new Map([["demo", { readOnly: driver, readWrite: driver }]]));
    const client = new DatabaseClient(channel);
    onTestFinished(async () => {
        await close();
        await db.close();
    });
    (await client.initialize())._unsafeUnwrap();
    const reader = (await client.request("connection.open", { profile: "demo" }))._unsafeUnwrap();
    expect(reader.capabilities).toMatchObject({
        cancellation: false,
        syntaxDiagnostics: true,
        scripts: true,
        routines: true,
        builtInCatalog: true,
    });
    const { connectionId } = reader;
    expect((await client.request("catalog.list", { connectionId }))._unsafeUnwrap()).toContainEqual(
        expect.objectContaining({ table: "items", primaryKey: true }),
    );
    expect(
        (await client.request("catalog.list", { connectionId, builtIn: true }))._unsafeUnwrap().length,
    ).toBeGreaterThan(0);
    expect((await client.request("catalog.routines", { connectionId })).isOk()).toBe(true);
    expect(
        (
            await client.request("query.checkSyntax", { connectionId, statements: ["select 1", "selec 2"] })
        )._unsafeUnwrap(),
    ).toMatchObject([{ statement: 1, offset: 0 }]);
    for (const sql of [
        "INSERT INTO items VALUES (2)",
        "UPDATE items SET id=2",
        "DELETE FROM items",
        "WITH d AS (DELETE FROM items RETURNING *) SELECT * FROM d",
        "SET TRANSACTION READ WRITE",
    ]) {
        expect((await client.request("query.execute", { connectionId, sql }))._unsafeUnwrapErr().kind).toBe(
            "permission",
        );
    }
    const { queryId } = (
        await client.request("query.execute", {
            connectionId,
            sql: "SELECT i AS x, i AS x, 9223372036854775807::bigint, 1.234567890123456789::numeric, true FROM generate_series(1,2) i",
        })
    )._unsafeUnwrap();
    const handle = { queryId, connectionId };
    expect((await client.request("query.cancel", handle))._unsafeUnwrapErr().kind).toBe("invalidRequest");
    const first = (await client.request("query.fetch", { ...handle, limit: 1 }))._unsafeUnwrap();
    expect(first.rows[0]).toEqual([
        1,
        1,
        { type: "bigint", value: "9223372036854775807" },
        { type: "decimal", value: "1.234567890123456789" },
        true,
    ]);
    expect(first.done).toBe(false);
    expect((await client.request("query.fetch", handle))._unsafeUnwrap().done).toBe(true);
    expect((await client.request("query.fetch", handle)).isErr()).toBe(true);
    const writer = (await client.request("connection.open", { profile: "demo", mode: "readWrite" }))._unsafeUnwrap();
    const denied = (
        await client.request("query.execute", { connectionId: writer.connectionId, sql: "DROP TABLE items" })
    )._unsafeUnwrapErr();
    expect(denied.kind).toBe("permission");
    expect(denied).not.toHaveProperty("sqlState");
    await close();
    expect((await db.query("SELECT * FROM items")).rows).toEqual([{ id: 1 }]);
}, 15000);

test("opt-in DDL and scripts commit atomically, roll back on error and truncate previews", async ({
    onTestFinished,
}) => {
    const db = await PGlite.create();
    const driver = pgliteDriver(db, { allowSchemaChanges: true });
    const writer = (await driver.connect("readWrite"))._unsafeUnwrap();
    const reader = (await driver.connect("readOnly"))._unsafeUnwrap();
    onTestFinished(async () => {
        await reader.close();
        await writer.close();
        await db.close();
    });
    expect((await reader.execute("CREATE TABLE items(id int)"))._unsafeUnwrapErr().kind).toBe("permission");
    async function script(sql: string) {
        const { queryId } = (await writer.execute(sql, true))._unsafeUnwrap();
        if (!writer.scriptResult) throw new Error("Missing script support");
        return writer.scriptResult(queryId);
    }
    const result = (
        await script(
            "CREATE TABLE items(id int PRIMARY KEY); ALTER TABLE items ADD COLUMN label text; INSERT INTO items VALUES(1,'a;λ'); SELECT * FROM generate_series(1,501);",
        )
    )._unsafeUnwrap();
    expect(result[3]).toMatchObject({ rowCount: 501, truncated: true });
    expect(result[3]?.rows).toHaveLength(500);
    expect((await script("DELETE FROM items; SELECT missing;"))._unsafeUnwrapErr()).toMatchObject({
        rolledBack: true,
        kind: "database",
        position: 27,
        sqlState: "42703",
    });
    expect((await db.query("SELECT * FROM items")).rows).toEqual([{ id: 1, label: "a;λ" }]);
    expect((await script("DROP TABLE items;")).isOk()).toBe(true);
}, 15000);

test("Full SQL is opt-in and supports native SQL and user-managed transactions across RPC runs", async ({
    onTestFinished,
}) => {
    const db = await PGlite.create();
    const driver = pgliteDriver(db);
    const [channel, server] = createMemoryTransport();
    const close = attachDispatcher(
        server,
        new Map([
            ["restricted", { readOnly: driver, readWrite: driver }],
            ["course", { readOnly: driver, fullSql: driver }],
        ]),
    );
    const client = new DatabaseClient(channel);
    onTestFinished(async () => {
        await close();
        await db.close();
    });
    (await client.initialize())._unsafeUnwrap();
    expect((await client.request("profiles.list", {}))._unsafeUnwrap()).toEqual([
        { name: "restricted", modes: ["readOnly", "readWrite"] },
        { name: "course", modes: ["readOnly", "fullSql"] },
    ]);
    expect(
        (await client.request("connection.open", { profile: "restricted", mode: "fullSql" }))._unsafeUnwrapErr().kind,
    ).toBe("permission");
    const reader = (await client.request("connection.open", { profile: "course" }))._unsafeUnwrap();
    expect(reader.mode).toBe("readOnly");
    const { connectionId } = (
        await client.request("connection.open", { profile: "course", mode: "fullSql" })
    )._unsafeUnwrap();
    async function run(sql: string) {
        const { queryId } = (await client.request("query.execute", { connectionId, sql }))._unsafeUnwrap();
        return (await client.request("query.fetch", { connectionId, queryId }))._unsafeUnwrap();
    }
    async function script(sql: string) {
        const { queryId } = (
            await client.request("query.execute", { connectionId, sql, script: true })
        )._unsafeUnwrap();
        return client.request("query.scriptResult", { connectionId, queryId });
    }
    const ddl = (
        await script(`
        CREATE TABLE items(id int PRIMARY KEY);
        CREATE INDEX items_idx ON items(id);
        CREATE VIEW visible_items AS SELECT * FROM items;
        CREATE POLICY items_policy ON items USING (true);
        VACUUM items;
        EXPLAIN ANALYZE SELECT * FROM visible_items;
    `)
    )._unsafeUnwrap();
    expect(ddl.map((result) => result.command)).toEqual(["CREATE", "CREATE", "CREATE", "CREATE", "VACUUM", "EXPLAIN"]);
    expect(ddl[5]?.rows[0]?.[0]).toContain("actual time");
    await run("PREPARE find_item(int) AS SELECT id FROM items WHERE id=$1");
    await run("BEGIN");
    await run("SET LOCAL enable_seqscan = off");
    expect((await run("SHOW enable_seqscan")).rows).toEqual([["off"]]);
    await run("INSERT INTO items VALUES(1)");
    expect((await run("EXECUTE find_item(1)")).rows).toEqual([[1]]);
    await run("ROLLBACK");
    expect((await run("SHOW enable_seqscan")).rows).toEqual([["on"]]);
    expect((await run("EXECUTE find_item(1)")).rows).toEqual([]);
    (await script("BEGIN; INSERT INTO items VALUES(2); COMMIT;"))._unsafeUnwrap();
    const failure = (
        await script("INSERT INTO items VALUES (3); SELECT missing; DELETE FROM items;")
    )._unsafeUnwrapErr();
    expect(failure.message).toContain("Statement 2");
    expect(failure.sqlState).toBe("42703");
    expect(failure.rolledBack).toBeUndefined();
    expect((await run("SELECT id FROM items ORDER BY id")).rows).toEqual([[2], [3]]);
    expect((await script("BEGIN; SELECT 1/0;"))._unsafeUnwrapErr().rolledBack).toBeUndefined();
    expect((await client.request("query.execute", { connectionId, sql: "SELECT 1" }))._unsafeUnwrapErr()).toMatchObject(
        {
            kind: "database",
            sqlState: "25P02",
        },
    );
    await run("ROLLBACK");
    for (const sqlState of ["55P03", "40001", "40P01", "57014"]) {
        const sql = `DO $$ BEGIN RAISE SQLSTATE '${sqlState}'; END $$`;
        expect((await client.request("query.execute", { connectionId, sql }))._unsafeUnwrapErr()).toMatchObject({
            kind: sqlState === "57014" ? "cancellation" : "database",
            sqlState,
        });
    }
    await run("BEGIN");
    await run("DELETE FROM items");
    (await client.request("connection.open", { profile: "course" }))._unsafeUnwrap();
    expect((await db.query("SELECT id FROM items ORDER BY id")).rows).toEqual([{ id: 2 }, { id: 3 }]);
}, 15000);
