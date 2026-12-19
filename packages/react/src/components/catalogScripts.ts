import type { CatalogColumn } from "@uidex-kit/protocol";

const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';

export function relationSelect({ schema, table }: Pick<CatalogColumn, "schema" | "table">) {
    const qualified = schema ? quote(schema) + "." + quote(table) : quote(table);
    return { qualified, select: "SELECT * FROM " + qualified + " LIMIT 2000;" };
}

export function catalogScripts(columns: CatalogColumn[]) {
    const first = columns[0];
    if (!first) throw new Error("Missing catalog columns");
    const { qualified } = relationSelect(first);
    const names = columns.map((c) => quote(c.column)).join(", ");
    const kind = first.kind ?? "table";
    const types = new Map([
        ["table", "TABLE"],
        ["view", "VIEW"],
        ["materialized view", "MATERIALIZED VIEW"],
        ["foreign table", "FOREIGN TABLE"],
    ]);
    const type = types.get(kind);
    const definitions = columns.map((c) => quote(c.column) + " " + c.dataType + (c.nullable ? "" : " NOT NULL"));
    const keys = columns.filter((c) => c.primaryKey).map((c) => quote(c.column));
    if (keys.length) definitions.push("PRIMARY KEY (" + keys.join(", ") + ")");
    return {
        name: first.table,
        qualified,
        names,
        select: "SELECT * FROM " + qualified + " LIMIT 100;",
        count: "SELECT count(*) FROM " + qualified + ";",
        create:
            kind === "table" ? "CREATE TABLE " + qualified + " (\n    " + definitions.join(",\n    ") + "\n);" : null,
        drop: type ? "DROP " + type + " " + qualified + ";" : null,
        truncate: kind === "table" ? "TRUNCATE TABLE " + qualified + ";" : null,
    };
}
