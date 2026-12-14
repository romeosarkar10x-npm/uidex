import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import type { QueryPage } from "@uidex-kit/protocol";
import { resultText, resultValue } from "./resultValue.js";

export const minColumnWidth = 48;
const trimmedWidth = 320;

export function useResultColumns(
    data: Pick<QueryPage, "rows" | "columns">,
    table: RefObject<HTMLTableElement | null>,
    trim: boolean,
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
    }, [table]);
    return useMemo(() => {
        const ctx =
            typeof CanvasRenderingContext2D === "undefined" ? null : document.createElement("canvas").getContext("2d");
        if (ctx) ctx.font = font.css;
        const measure = (s: string) => (ctx ? ctx.measureText(s).width : s.length * 8);
        return data.columns.map((column, i) => {
            if (ctx) ctx.font = "bold " + font.css;
            let width = Math.max(minColumnWidth, Math.ceil(measure(column.name)) + 40);
            if (ctx) ctx.font = font.css;
            for (const row of data.rows) {
                if (trim && width >= trimmedWidth) break;
                const value = resultText(resultValue(row[i] ?? null, column.typeId)).replace(/[\t\n\f\r ]+/g, " ");
                width = Math.max(width, Math.ceil(measure(value)) + 16);
            }
            return trim ? Math.min(trimmedWidth, width) : width;
        });
    }, [data.rows, data.columns, font, trim]);
}
