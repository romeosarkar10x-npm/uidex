import type { ComponentPropsWithoutRef } from "react";

type PanelResizeProps = ComponentPropsWithoutRef<"div"> & { "aria-orientation": "horizontal" | "vertical" };

export function PanelResizeHandle(props: PanelResizeProps) {
    const vertical = props["aria-orientation"] === "vertical";
    return (
        <div
            {...props}
            data-component="PanelResizeHandle"
            role="separator"
            tabIndex={0}
            className={[
                "uidex:z-1 uidex:flex uidex:flex-none uidex:items-center uidex:justify-center uidex:touch-none uidex:rounded-none uidex:text-muted uidex:hover:bg-accent/20 uidex:active:bg-accent/20 uidex:focus-visible:bg-accent/20 uidex:hover:text-accent uidex:active:text-accent uidex:focus-visible:text-accent",
                "uidex:before:absolute uidex:before:bg-line uidex:before:pointer-events-none uidex:hover:before:bg-accent uidex:active:before:bg-accent uidex:focus-visible:before:bg-accent",
                vertical
                    ? "uidex:absolute uidex:-right-[4px] uidex:inset-y-0 uidex:w-[9px] uidex:cursor-col-resize uidex:before:w-px uidex:before:h-full"
                    : "uidex:relative uidex:-my-[4px] uidex:h-[9px] uidex:cursor-row-resize uidex:before:h-px uidex:before:w-full",
            ].join(" ")}
        >
            <span
                aria-hidden="true"
                className={`uidex:relative uidex:pointer-events-none uidex:bg-current ${vertical ? "uidex:w-[3px] uidex:h-[24px]" : "uidex:h-[3px] uidex:w-[24px]"}`}
            />
        </div>
    );
}
