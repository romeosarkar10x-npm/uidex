import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { resultText, resultValue } from "./resultValue.js";

export const minColumnWidth = 48;
interface ColumnSize {
    minimum: number;
    preferred: number;
}

export function fitResultColumns(sizes: ColumnSize[], overrides: ReadonlyMap<number, number>, available: number) {
    const columns = sizes.map(({ minimum, preferred }, index) => {
        const override = overrides.get(index);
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
    // When all columns are fixed, preserve the most recent resize and let the others fill any gap.
    const lastResized = Array.from(overrides.keys()).at(-1);
    const stretch = automatic.length
        ? automatic
        : columns.filter(({ index }) => columns.length === 1 || index !== lastResized);
    stretch.forEach((column, position) => {
        const extra = Math.floor(spare / (stretch.length - position));
        column.width += extra;
        spare -= extra;
    });
    return columns.map(({ width }) => width);
}

export function useResultColumns(data: Pick<QueryPage, "rows" | "columns">, table: RefObject<HTMLTableElement | null>) {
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
    }, [table]);
    return useMemo(() => {
        const ctx =
            typeof CanvasRenderingContext2D === "undefined" ? null : document.createElement("canvas").getContext("2d");
        if (ctx) ctx.font = font.css;
        const measure = (s: string) => (ctx ? ctx.measureText(s).width : s.length * 8);
        return data.columns.map((column, i) => {
            if (ctx) ctx.font = "bold " + font.css;
            const minimum = Math.max(minColumnWidth, Math.ceil(measure(column.name)) + 40);
            let preferred = minimum;
            if (ctx) ctx.font = font.css;
            for (const row of data.rows) {
                const value = resultText(resultValue(row[i] ?? null, column.typeId)).replace(/[\t\n\f\r ]+/g, " ");
                preferred = Math.max(preferred, Math.ceil(measure(value)) + 16);
            }
            return { minimum, preferred };
        });
    }, [data.rows, data.columns, font]);
}
