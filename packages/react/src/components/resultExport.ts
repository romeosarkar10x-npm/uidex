import type { Cell, QueryPage } from "@uidex-kit/protocol";
import stringWidth from "string-width";
import { cellLiteral, delimitedField, quoteIdentifier, uniqueKeys } from "./resultCopy.js";
import { resultValue } from "./resultValue.js";

export const exportFormats = {
    csv: ["CSV", "text/csv", "csv"],
    tsv: ["TSV", "text/tab-separated-values", "tsv"],
    ascii: ["ASCII table", "text/plain", "txt"],
    json: ["JSON", "application/json", "json"],
    ndjson: ["JSON Lines", "application/x-ndjson", "jsonl"],
    markdown: ["Markdown table", "text/markdown", "md"],
    sql: ["SQL INSERT", "text/plain", "sql"],
} as const;
export type ExportFormat = keyof typeof exportFormats;
export type ExportRows = (signal: AbortSignal) => AsyncIterable<QueryPage["rows"]> | Iterable<QueryPage["rows"]>;

function textValue(cell: Cell) {
    if (cell === null) return "NULL";
    return typeof cell === "object" ? cell.value : String(cell);
}

function markdownRow(fields: string[]) {
    const escaped = fields.map((value) =>
        value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll("\\", "\\\\")
            .replaceAll("|", "\\|")
            .replace(/\r\n?|\n/g, "<br>"),
    );
    return "| " + escaped.join(" | ") + " |\n";
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function tableLines(text: string) {
    const lines: string[] = [];
    for (const line of text.replaceAll("\t", "\\t").replace(/\r\n?/g, "\n").split("\n")) {
        if (stringWidth(line) <= 80) {
            lines.push(line);
            continue;
        }
        let part = "",
            width = 0;
        for (const { segment } of graphemes.segment(line)) {
            const size = stringWidth(segment);
            if (width + size > 80) {
                lines.push(part);
                part = "";
                width = 0;
            }
            part += segment;
            width += size;
        }
        lines.push(part);
    }
    return lines;
}

async function asciiTable(names: string[], pages: ExportRows, signal: AbortSignal) {
    const widths = names.map((name) => tableLines(name).reduce((width, line) => Math.max(width, stringWidth(line)), 1));
    for await (const rows of pages(signal)) {
        signal.throwIfAborted();
        for (const row of rows)
            row.forEach((cell, i) => {
                for (const line of tableLines(textValue(cell))) widths[i] = Math.max(widths[i] ?? 0, stringWidth(line));
            });
    }
    const border = "+" + widths.map((width) => "-".repeat(width + 2)).join("+") + "+\n";
    function render(fields: string[]) {
        const cells = fields.map(tableLines);
        const count = Math.max(...cells.map((lines) => lines.length));
        return Array.from(
            { length: count },
            (_, i) =>
                "| " +
                cells
                    .map((lines, c) => {
                        const line = lines[i] ?? "";
                        return line + " ".repeat((widths[c] ?? 0) - stringWidth(line));
                    })
                    .join(" | ") +
                " |\n",
        ).join("");
    }
    const parts: BlobPart[] = [border, render(names), border];
    for await (const rows of pages(signal)) {
        signal.throwIfAborted();
        parts.push(new Blob([rows.map((row) => render(row.map(textValue))).join("")]));
    }
    parts.push(border);
    return parts;
}

export async function serializeResult(
    format: ExportFormat,
    columns: QueryPage["columns"],
    pages: ExportRows,
    signal: AbortSignal,
    target?: string | null,
) {
    const type = exportFormats[format][1] + ";charset=utf-8";
    const names = columns.map((column) => column.name);
    if (format === "ascii") return new Blob(await asciiTable(names, pages, signal), { type });
    const parts: BlobPart[] = [];
    const sep = format === "csv" ? "," : "\t";
    const delimiter = format === "csv" ? "\r\n" : "\n";
    if (format === "csv" || format === "tsv")
        parts.push(names.map((name) => delimitedField(name, sep)).join(sep) + delimiter);
    if (format === "markdown") parts.push(markdownRow(names), markdownRow(names.map(() => "---")));
    if (format === "json") parts.push("[");
    const keys = uniqueKeys(names).map((key) => JSON.stringify(key) + ":");
    const insert =
        "INSERT INTO " + (target ?? "table_name") + " (" + names.map(quoteIdentifier).join(", ") + ") VALUES (";
    let first = true;
    for await (const rows of pages(signal)) {
        signal.throwIfAborted();
        const lines = rows.map((row) => {
            if (format === "sql")
                return insert + row.map((cell, i) => cellLiteral(cell, columns[i]?.typeId ?? 0)).join(", ") + ");\n";
            if (format === "markdown") return markdownRow(row.map(textValue));
            if (format === "csv" || format === "tsv")
                return (
                    row.map((cell) => delimitedField(cell === null ? null : textValue(cell), sep)).join(sep) + delimiter
                );
            const fields = row.map((cell, i) => {
                const oid = columns[i]?.typeId ?? 0;
                // Keep PostgreSQL JSON numbers at their original precision.
                const json =
                    (oid === 114 || oid === 3802) && typeof cell === "string"
                        ? cell.replace(/\r|\n/g, " ")
                        : JSON.stringify(resultValue(cell, oid));
                return (keys[i] ?? "") + json;
            });
            const prefix = format === "json" && !first ? ",\n" : "";
            first = false;
            return prefix + "{" + fields.join(",") + "}" + (format === "ndjson" ? "\n" : "");
        });
        parts.push(new Blob([lines.join("")]));
    }
    if (format === "json") parts.push("]\n");
    return new Blob(parts, { type });
}
