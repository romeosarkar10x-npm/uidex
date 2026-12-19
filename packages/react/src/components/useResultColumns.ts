import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { resultText, resultValue } from "./resultValue.js";

export const minColumnWidth = 48;
interface ColumnSize {
    minimum: number;
    preferred: number;
}

export function fitResultColumns(
    sizes: ColumnSize[],
    overrides: ReadonlyMap<number, number>,
    available: number,
    fixedLeft: readonly number[] = [],
) {
    const columns = sizes.map(({ minimum, preferred }, index) => {
        const override = overrides.get(index) ?? fixedLeft[index];
        return { index, width: override ?? minimum, need: preferred - minimum, automatic: override === undefined };
    });
    let spare = Math.max(0, available - columns.reduce((sum, { width }) => sum + width, 0));
    // Satisfy smaller content needs first so unusually long values share the space left over.
    const automatic = columns.filter((column) => column.automatic).sort((a, b) => a.need - b.need);
    automatic.forEach((column, position) => {
        const extra = Math.min(column.need, Math.floor(spare / (automatic.length - position)));
        column.width += extra;
        spare -= extra;
    });
    // Leave any trailing gap when the user explicitly shrinks the last column.
    automatic.forEach((column, position) => {
        const extra = Math.floor(spare / (automatic.length - position));
        column.width += extra;
        spare -= extra;
    });
    return columns.map(({ width }) => width);
}

const maxSamples = 128;
const maxCharacters = 512;

export function measureColumnValues(
    rows: QueryPage["rows"],
    index: number,
    typeId: number,
    measure: (text: string) => number,
) {
    let widest = 0;
    const count = Math.min(rows.length, maxSamples);
    // Spread the sample across the result, including the first and last rows.
    for (let i = 0; i < count; i++) {
        const row = Math.floor((i * (rows.length - 1)) / Math.max(1, count - 1));
        const cell = rows[row]?.[index] ?? null;
        const raw = typeof cell === "string" ? cell : cell && typeof cell === "object" ? cell.value : "";
        // Check wire length before parsing JSON or arrays. Only sizing uses this estimate.
        if (raw.length > maxCharacters) return Math.max(widest, measure("M".repeat(maxCharacters)));
        const text = resultText(resultValue(cell, typeId)).slice(0, maxCharacters);
        widest = Math.max(widest, measure(text.replace(/[\t\n\f\r ]+/g, " ")));
    }
    return widest;
}

export function useResultColumns(
    data: Pick<QueryPage, "rows" | "columns">,
    table: RefObject<HTMLTableElement | null>,
    fontSize: number,
) {
    const [font, setFont] = useState({ css: "13px monospace" });
    useLayoutEffect(() => {
        const el = table.current;
        if (!el) return;
        const measure = () => {
            const style = getComputedStyle(el);
            setFont({ css: style.fontSize + " " + style.fontFamily });
        };
        measure();
        if (typeof FontFaceSet === "undefined") return;
        const fonts = el.ownerDocument.fonts;
        fonts.addEventListener("loadingdone", measure);
        return () => {
            fonts.removeEventListener("loadingdone", measure);
        };
    }, [table, fontSize]);
    return useMemo(() => {
        const ctx =
            typeof CanvasRenderingContext2D === "undefined" ? null : document.createElement("canvas").getContext("2d");
        if (ctx) ctx.font = font.css;
        const measure = (s: string) => (ctx ? ctx.measureText(s).width : s.length * 8);
        return data.columns.map((column, i) => {
            if (ctx) ctx.font = "bold " + font.css;
            const minimum = Math.max(minColumnWidth, Math.ceil(measure(column.name)) + 40);
            if (ctx) ctx.font = font.css;
            const content = measureColumnValues(data.rows, i, column.typeId, measure);
            const preferred = Math.max(minimum, Math.ceil(content) + 16);
            return { minimum, preferred };
        });
    }, [data.rows, data.columns, font]);
}
