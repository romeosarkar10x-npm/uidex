import type { Cell, QueryPage } from "@uidex-kit/protocol";
import { resultText, resultValue, type Value } from "./resultValue.js";

export type CopyFormat = "cells" | "headers" | "rows" | "columns" | "names" | "csv" | "json" | "sql";
export interface CopySource {
    columns: QueryPage["columns"];
    rows: QueryPage["rows"];
    selected: ReadonlySet<string>;
    target: string | null | undefined;
}

const quoteLiteral = (value: string) => "'" + value.replaceAll("'", "''") + "'";
export const quoteIdentifier = (name: string) =>
    /^[a-z_][a-z0-9_]*$/.test(name) ? name : '"' + name.replaceAll('"', '""') + '"';

function arrayLiteral(array: Value[]): string {
    return (
        "{" +
        array
            .map((item) => {
                if (Array.isArray(item)) return arrayLiteral(item);
                if (item === null) return "NULL";
                if (typeof item !== "string" && typeof item !== "object") return String(item);
                const text = typeof item === "string" ? item : JSON.stringify(item);
                return '"' + text.replaceAll("\\", "\\\\").replaceAll('"', '\\"') + '"';
            })
            .join(",") +
        "}"
    );
}
function literal(value: Value): string {
    if (value === null) return "NULL";
    if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
    if (typeof value === "number") return String(value);
    if (Array.isArray(value)) return quoteLiteral(arrayLiteral(value));
    return quoteLiteral(typeof value === "string" ? value : JSON.stringify(value));
}

export function cellLiteral(cell: Cell, typeId: number): string {
    // For JSON columns PostgreSQL already sent a valid literal, including JSON strings and JSON null.
    if ((typeId === 114 || typeId === 3802) && typeof cell === "string") return quoteLiteral(cell);
    if (
        cell &&
        typeof cell === "object" &&
        (cell.type === "bigint" || cell.type === "decimal") &&
        /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cell.value)
    )
        return cell.value;
    return literal(resultValue(cell, typeId));
}

export function delimitedField(value: Value, separator: string) {
    const text = value === null ? "" : resultText(value);
    return text.includes(separator) || /["\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function selectedAxes(selected: ReadonlySet<string>) {
    const rows = new Set<number>(),
        columns = new Set<number>();
    for (const key of selected) {
        const split = key.indexOf(":");
        rows.add(Number(key.slice(0, split)));
        columns.add(Number(key.slice(split + 1)));
    }
    return { rows: [...rows].sort((a, b) => a - b), columns: [...columns].sort((a, b) => a - b) };
}

export const countLabel = (count: number, noun: string) =>
    count.toLocaleString("en-US") + " " + noun + (count === 1 ? "" : "s");

export function uniqueKeys(names: string[]) {
    const used = new Set<string>(),
        reserved = new Set(names);
    return names.map((name) => {
        let key = name;
        for (let suffix = 2; used.has(key); suffix++) {
            key = name + "_" + String(suffix);
            while (reserved.has(key)) key = name + "_" + String(++suffix);
        }
        used.add(key);
        return key;
    });
}

export function formatCopy(source: CopySource, format: CopyFormat) {
    const axes = selectedAxes(source.selected);
    const rowIds = format === "columns" ? source.rows.map((_, i) => i) : axes.rows;
    const colIds = format === "rows" ? source.columns.map((_, i) => i) : axes.columns;
    const names = colIds.map((i) => source.columns[i]?.name ?? "");
    const selected = (r: number, c: number) =>
        format === "rows" || format === "columns" || source.selected.has(String(r) + ":" + String(c));
    const value = (r: number, c: number) => resultValue(source.rows[r]?.[c] ?? null, source.columns[c]?.typeId ?? 0);
    const count = countLabel(source.selected.size, "cell");
    const rowCount = countLabel(rowIds.length, "row");
    if (format === "cells" && source.selected.size === 1) {
        const [row = -1] = rowIds;
        const [column = -1] = colIds;
        const cell = source.rows[row]?.[column];
        const text = cell == null ? "" : typeof cell === "object" ? cell.value : String(cell);
        return { text, status: "Copied " + count };
    }
    if (format === "names")
        return { text: names.join(", "), status: "Copied " + countLabel(names.length, "column name") };
    if (format === "json") {
        const keys = uniqueKeys(source.columns.map((column) => column.name));
        const objects = rowIds.map((r) =>
            Object.fromEntries(colIds.filter((c) => selected(r, c)).map((c) => [keys[c] ?? "", value(r, c)] as const)),
        );
        return { text: JSON.stringify(objects, null, 2), status: "Copied " + rowCount + " as JSON" };
    }
    if (format === "sql") {
        const target = source.target ?? "table_name";
        const prefix = "INSERT INTO " + target + " (" + names.map(quoteIdentifier).join(", ") + ") VALUES (";
        const text = rowIds
            .map((r) => {
                const fields = colIds.map((c) =>
                    selected(r, c)
                        ? cellLiteral(source.rows[r]?.[c] ?? null, source.columns[c]?.typeId ?? 0)
                        : "DEFAULT",
                );
                return prefix + fields.join(", ") + ");";
            })
            .join("\n");
        return { text, status: "Copied " + countLabel(rowIds.length, "INSERT") + " into " + target };
    }
    const sep = format === "csv" ? "," : "\t";
    const lines = rowIds.map((r) =>
        colIds.map((c) => (selected(r, c) ? delimitedField(value(r, c), sep) : "")).join(sep),
    );
    if (format === "csv" || format === "headers")
        lines.unshift(names.map((name) => delimitedField(name, sep)).join(sep));
    const amounts = {
        csv: rowCount + " as CSV",
        headers: count + " with column names",
        rows: rowCount,
        columns: countLabel(colIds.length, "column"),
        cells: count,
    };
    return { text: lines.join("\n"), status: "Copied " + amounts[format] };
}
