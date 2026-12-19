import initSqlJs from "sql.js";
import wasm from "sql.js/dist/sql-wasm-browser.wasm?url";
import { catalog, inventory } from "./inventory.js";
import type { QueryPage } from "@uidex-kit/protocol";

// Each query has a disposable SQLite instance so Stop can interrupt even a busy query.
async function prepare(sql: string) {
    const SQL = await initSqlJs({ locateFile: () => wasm });
    const db = new SQL.Database();
    db.run("CREATE TABLE records (" + catalog.map((c) => c.column + " " + c.dataType + " NOT NULL").join(", ") + ")");
    for (const row of inventory) db.run("INSERT INTO records VALUES (?,?,?,?,?,?,?)", row);
    db.run("PRAGMA query_only = ON");
    const statement = db.prepare(sql);
    const columns = statement.getColumnNames().map((name) => ({ name, typeId: 0 }));
    let more = statement.step();
    return (limit: number): QueryPage => {
        const rows: QueryPage["rows"] = [];
        while (more && rows.length < limit) {
            rows.push(
                statement
                    .get()
                    .map((cell) =>
                        cell instanceof Uint8Array
                            ? { type: "binary", value: btoa(Array.from(cell, (x) => String.fromCharCode(x)).join("")) }
                            : cell,
                    ),
            );
            more = statement.step();
        }
        return { columns, rows, done: !more, affectedRows: null };
    };
}
let cursor: ReturnType<typeof prepare> | undefined;
self.onmessage = ({ data }: MessageEvent<{ sql: string; limit: number }>) => {
    cursor ??= prepare(data.sql);
    void cursor
        .then((read) => {
            self.postMessage(read(data.limit));
        })
        .catch((error: unknown) => {
            self.postMessage(error instanceof Error ? error.message : "SQLite query failed");
        });
};
