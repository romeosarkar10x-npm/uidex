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
    expect(
        (
            await client.request("query.execute", { connectionId: writer.connectionId, sql: "DROP TABLE items" })
        )._unsafeUnwrapErr().kind,
    ).toBe("permission");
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
    });
    expect((await db.query("SELECT * FROM items")).rows).toEqual([{ id: 1, label: "a;λ" }]);
    expect((await script("DROP TABLE items;")).isOk()).toBe(true);
}, 15000);
