import { DatabaseClient } from "@uidex-kit/client";
import { attachDispatcher, type AccessProfile } from "@uidex-kit/server";
import { createMemoryTransport } from "@uidex-kit/transport-memory";
import { expect, test } from "vitest";
import { postgresDriver } from "../src/index.js";
import { startPostgres } from "./fixture.js";

function peer(profile: AccessProfile) {
    const [channel, server] = createMemoryTransport();
    attachDispatcher(server, new Map([["books", profile]]));
    return new DatabaseClient(channel);
}

test("lists grants, opens both database roles, isolates peers and releases connections", async ({ onTestFinished }) => {
    const db = await startPostgres();
    onTestFinished(() => db.close());
    const missing = postgresDriver({ ...db.reader, database: "missing_database" });
    expect((await missing.connect("readOnly"))._unsafeUnwrapErr()).toEqual({
        kind: "database",
        message: "Could not open PostgreSQL connection",
        sqlState: "3D000",
    });
    const readOnly = postgresDriver(db.reader);
    const client = peer({ readOnly, readWrite: postgresDriver(db.writer) });
    const restricted = peer({ readOnly });
    try {
        expect((await restricted.request("profiles.list", {}))._unsafeUnwrapErr().kind).toBe("permission");
        await client.initialize();
        await restricted.initialize();
        expect((await restricted.request("profiles.list", {}))._unsafeUnwrap()).toEqual([
            { name: "books", modes: ["readOnly"] },
        ]);
        expect(
            (await restricted.request("connection.open", { profile: "books", mode: "readWrite" }))._unsafeUnwrapErr()
                .kind,
        ).toBe("permission");
        const first = (await client.request("connection.open", { profile: "books" }))._unsafeUnwrap();
        expect(first.mode).toBe("readOnly");
        expect(first.capabilities.schemas).toBe(true);
        expect((await client.request("catalog.list", { connectionId: first.connectionId }))._unsafeUnwrap()).toEqual([
            {
                schema: "demo",
                table: "books",
                kind: "table",
                column: "id",
                dataType: "integer",
                nullable: false,
                primaryKey: true,
            },
            {
                schema: "demo",
                table: "books",
                kind: "table",
                column: "title",
                dataType: "text",
                nullable: false,
                primaryKey: false,
            },
        ]);
        await db.pool.query(`
            CREATE FUNCTION demo.book_name(integer) RETURNS text LANGUAGE sql AS 'SELECT NULL::text';
            CREATE FUNCTION demo.book_name(text) RETURNS text LANGUAGE sql AS 'SELECT NULL::text';
            REVOKE EXECUTE ON FUNCTION demo.book_name(text) FROM PUBLIC;
            CREATE FUNCTION hidden.book_name(integer) RETURNS text LANGUAGE sql AS 'SELECT NULL::text';
        `);
        expect(
            (await client.request("catalog.routines", { connectionId: first.connectionId }))._unsafeUnwrap(),
        ).toEqual([{ schema: "demo", kind: "function", name: "book_name", arguments: "integer", resultType: "text" }]);
        const builtIns = (
            await client.request("catalog.list", { connectionId: first.connectionId, builtIn: true })
        )._unsafeUnwrap();
        expect(
            builtIns.some((row) => row.schema === "pg_catalog" && row.table === "pg_class" && row.column === "relname"),
        ).toBe(true);
        expect(builtIns.some((row) => row.schema === "demo")).toBe(false);
        expect(
            (await restricted.request("catalog.list", { connectionId: first.connectionId }))._unsafeUnwrapErr().kind,
        ).toBe("permission");
        const second = (
            await client.request("connection.open", { profile: "books", mode: "readWrite" })
        )._unsafeUnwrap();
        expect(second.mode).toBe("readWrite");
        expect(
            (await client.request("catalog.list", { connectionId: first.connectionId }))._unsafeUnwrapErr().kind,
        ).toBe("permission");
        expect(
            (await client.request("catalog.list", { connectionId: second.connectionId }))._unsafeUnwrap(),
        ).toHaveLength(2);
        expect((await db.pool.query("SELECT usename FROM pg_stat_activity WHERE usename LIKE 'uidex_%'")).rows).toEqual(
            [{ usename: "uidex_writer" }],
        );
        expect((await client.request("connection.close", { connectionId: second.connectionId })).isOk()).toBe(true);
        await restricted.request("connection.open", { profile: "books" });
    } finally {
        restricted.dispose();
        client.dispose();
    }
    await expect
        .poll(async () => (await db.pool.query("SELECT 1 FROM pg_stat_activity WHERE usename LIKE 'uidex_%'")).rowCount)
        .toBe(0);
}, 90_000);
