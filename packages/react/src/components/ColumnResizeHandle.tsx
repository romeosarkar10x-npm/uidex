import { useRef } from "react";
import { minColumnWidth } from "./useResultColumns.js";

export function ColumnResizeHandle({
    name,
    width,
    resize,
    boundary,
}: {
    name?: string;
    boundary?: number;
    width: number;
    resize: (width?: number) => void;
}) {
    const drag = useRef<{ x: number; width: number } | null>(null);
    const header = name !== undefined;
    return (
        <span
            data-component="ColumnResizeHandle"
            role={header ? "separator" : undefined}
            aria-orientation={header ? "vertical" : undefined}
            aria-hidden={header ? undefined : true}
            aria-label={header ? "Resize " + name : undefined}
            aria-valuemin={header ? minColumnWidth : undefined}
            aria-valuenow={header ? width : undefined}
            aria-valuetext={header ? String(width) + " pixels" : undefined}
            tabIndex={header ? 0 : undefined}
            data-uidex-tip={header ? "Drag or use arrow keys to resize. Double-click to fit." : undefined}
            style={boundary === undefined ? undefined : { left: boundary - 8 }}
            className={`uidex:absolute uidex:w-[8px] uidex:touch-none uidex:cursor-col-resize uidex:hover:bg-accent/40 uidex:focus-visible:bg-accent/40 ${header ? "uidex:right-0 uidex:inset-y-0" : "uidex:top-[24px] uidex:bottom-0 uidex:z-1"}`}
            onClick={(e) => {
                e.stopPropagation();
            }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                resize();
            }}
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                if (!header) e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, width };
            }}
            onPointerMove={(e) => {
                if (drag.current) resize(drag.current.width + e.clientX - drag.current.x);
            }}
            onLostPointerCapture={() => {
                drag.current = null;
            }}
            onKeyDown={(e) => {
                const step = e.shiftKey ? 64 : 8;
                if (e.key === "ArrowLeft") resize(width - step);
                else if (e.key === "ArrowRight") resize(width + step);
                else if (e.key === "Home") resize();
                else return;
                e.preventDefault();
                e.stopPropagation();
            }}
        />
    );
}
