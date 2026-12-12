import type { Cell } from "@uidex-kit/protocol";
import { parse } from "postgres-array";

export type Value = string | number | boolean | null | Value[] | { [key: string]: Value };
const numberArrays = new Set([1005, 1007, 1021, 1022, 1028]);
const textArrays = new Set([
    1001, 1002, 1003, 1008, 1009, 1014, 1015, 1016, 1115, 1182, 1183, 1185, 1187, 1231, 1270, 2951,
]);

function finiteNumber(value: string) {
    const number = Number(value);
    return Number.isFinite(number) ? number : value;
}

export function resultValue(cell: Cell, oid: number): Value {
    if (typeof cell === "object" && cell !== null) {
        if (cell.type === "bigint" && Number.isSafeInteger(Number(cell.value))) return Number(cell.value);
        return cell.value;
    }
    if (typeof cell !== "string") return cell;
    if (oid === 700 || oid === 701 || oid === 26) return finiteNumber(cell);
    if (oid === 114 || oid === 3802) return JSON.parse(cell) as Value;
    if (oid === 199 || oid === 3807) return parse(cell, (value) => JSON.parse(value) as Value);
    if (oid === 1000) return parse(cell, (value) => value === "t");
    if (numberArrays.has(oid)) return parse(cell, finiteNumber);
    if (textArrays.has(oid)) return parse(cell);
    return cell;
}

export function resultText(value: Value): string {
    return typeof value === "string" ? value : JSON.stringify(value);
}
