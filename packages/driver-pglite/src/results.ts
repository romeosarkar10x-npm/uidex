import type { Results } from "@electric-sql/pglite";
import { MAX_PAGE_BYTES, MAX_PAGE_ROWS, type QueryPage, type StatementResult } from "@uidex-kit/protocol";
import { cell, QueryFailure } from "@uidex-kit/postgres-common";

// Ask PGlite for PostgreSQL text before its JS parsers can lose precision.
export const parsers = Object.fromEntries(
    [16, 17, 20, 21, 23, 26, 114, 700, 701, 1082, 1114, 1184, 1700, 3802].map((oid) => [oid, String]),
);
const encoder = new TextEncoder();
const size = (value: unknown) => encoder.encode(JSON.stringify(value)).length;
type Result = Results<unknown[]>;
function columns(result: Result) {
    return result.fields.map(({ name, dataTypeID }) => ({ name, typeId: dataTypeID }));
}
function convert(result: Result, row: unknown[]) {
    return row.map((value, i) =>
        cell(
            value === null || typeof value === "string"
                ? value
                : JSON.stringify(value, (_, v: unknown) => (typeof v === "bigint" ? String(v) : v)),
            result.fields[i]?.dataTypeID ?? 0,
        ),
    );
}

export class Pages {
    private offset = 0;
    constructor(private readonly result: Result) {}
    fetch(limit: number) {
        const page: QueryPage = { columns: columns(this.result), rows: [], done: false, affectedRows: null };
        let remaining = MAX_PAGE_BYTES - size(page) - 32;
        if (remaining < 0) throw new QueryFailure("database", "Column metadata exceeds the size limit");
        while (this.offset < this.result.rows.length && page.rows.length < limit) {
            const row = convert(this.result, this.result.rows[this.offset] ?? []);
            remaining -= size(row) + 1;
            if (remaining < 0) {
                if (!page.rows.length) throw new QueryFailure("database", "A row exceeds the page size limit");
                break;
            }
            page.rows.push(row);
            this.offset++;
        }
        page.done = this.offset === this.result.rows.length;
        if (page.done && this.result.command !== "SELECT") page.affectedRows = this.result.affectedRows ?? null;
        return page;
    }
}

export class ScriptResults {
    readonly statements: StatementResult[] = [];
    private remaining = MAX_PAGE_BYTES - 2;
    append(result: Result) {
        const statement: StatementResult = {
            columns: columns(result),
            command: result.command ?? "",
            rowCount: result.rowCount ?? result.rows.length,
            rows: [],
            truncated: false,
        };
        this.remaining -= size(statement) + 1;
        if (this.remaining < 0) throw new QueryFailure("database", "Script results exceed the size limit");
        for (const raw of result.rows) {
            const row = convert(result, raw);
            const bytes = size(row) + 1;
            if (statement.rows.length >= MAX_PAGE_ROWS || bytes > this.remaining) {
                statement.truncated = true;
                break;
            }
            this.remaining -= bytes;
            statement.rows.push(row);
        }
        this.statements.push(statement);
    }
}
