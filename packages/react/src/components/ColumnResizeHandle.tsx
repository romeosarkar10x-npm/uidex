import { useRef } from "react";
import { minColumnWidth } from "./useResultColumns.js";

export function ColumnResizeHandle({
    name,
    width,
    resize,
    boundary,
}: {
    name: string;
    boundary: number;
    width: number;
    resize: (width?: number) => void;
}) {
    const drag = useRef<{ x: number; width: number } | null>(null);
    return (
        <span
            data-component="ColumnResizeHandle"
            role="separator"
            aria-orientation="vertical"
            aria-label={"Resize " + name}
            aria-description="Drag or use arrow keys to resize. Double-click or press Home to fit."
            aria-valuemin={minColumnWidth}
            aria-valuenow={width}
            aria-valuetext={String(width) + " pixels"}
            tabIndex={0}
            style={{ left: boundary }}
            className="uidex:absolute uidex:inset-y-0 uidex:z-2 uidex:w-[8px] uidex:-translate-x-full uidex:touch-none uidex:cursor-col-resize uidex:focus-visible:outline-none! uidex:after:pointer-events-none uidex:after:absolute uidex:after:inset-y-0 uidex:after:right-0 uidex:after:w-[2px] uidex:hover:after:bg-accent uidex:active:after:bg-accent uidex:focus-visible:after:bg-accent"
            onClick={(e) => {
                e.stopPropagation();
            }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                resize();
            }}
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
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
