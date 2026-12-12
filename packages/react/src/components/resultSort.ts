import { resultText, resultValue } from "./resultValue.js";
import type { QueryPage } from "@uidex-kit/protocol";

export type ResultSort = { column: number; direction: "ascending" | "descending" } | null;

export function nextSort(sort: ResultSort, column: number): ResultSort {
    if (sort?.column !== column) return { column, direction: "descending" };
    return sort.direction === "descending" ? { column, direction: "ascending" } : null;
}

const numericText = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$|^[+-]?Infinity$|^NaN$/;

export function sortRows(rows: QueryPage["rows"], sort: ResultSort, columns: QueryPage["columns"] = []) {
    const indices = rows.map((_, index) => index);
    if (!sort) return indices;
    const typeId = columns[sort.column]?.typeId ?? 0;
    const values = rows.map((row) => resultValue(row[sort.column] ?? null, typeId));
    const numeric = values.every(
        (value) =>
            value === null ||
            typeof value === "number" ||
            typeof value === "boolean" ||
            (typeof value === "string" && numericText.test(value)),
    );
    const keys = values.map((value) => (value == null ? null : numeric ? Number(value) : resultText(value)));
    const collator = new Intl.Collator();
    const direction = sort.direction === "ascending" ? 1 : -1;
    return indices.sort((left, right) => {
        const a = keys[left],
            b = keys[right];
        if (a == null || b == null) return Number(a == null) - Number(b == null);
        if (typeof a === "number" && typeof b === "number") {
            if (Number.isNaN(a) || Number.isNaN(b))
                return direction * (Number(Number.isNaN(a)) - Number(Number.isNaN(b)));
            return direction * (Number(a > b) - Number(a < b));
        }
        return direction * collator.compare(String(a), String(b));
    });
}
