import { preventBrowserMenu } from "./preventBrowserMenu.js";
import { explorerStyle, useExplorerTheme, useExplorerSettings } from "../settings.js";
import { Tooltip } from "./Tooltip.js";
import { surface } from "./styles.js";
import { IconButton } from "./IconButton.js";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { CloseIcon } from "../icons.js";
import { DatabaseExplorer, type DatabaseExplorerProps } from "./DatabaseExplorer.js";
export interface DatabaseDialogProps extends DatabaseExplorerProps {
    open: boolean;
    onClose: () => void;
    support?: { ok: true } | { ok: false; reason: string };
    headerActions?: ReactNode;
}
export function DatabaseDialog({
    open,
    onClose,
    support = { ok: true },
    headerActions,
    ...props
}: DatabaseDialogProps) {
    const { settings } = useExplorerSettings(props);
    const theme = useExplorerTheme(settings.theme);
    const ref = useRef<HTMLDialogElement>(null);
    const fromBackdrop = useRef(false);
    const title = useId();
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || !open) return;
        dialog.showModal();
        return () => {
            dialog.close();
        };
    }, [open]);
    const backdrop = (e: React.PointerEvent<HTMLDialogElement>) => {
        if (e.target !== e.currentTarget) return false;
        const rect = e.currentTarget.getBoundingClientRect();
        return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
    };
    return (
        <dialog
            data-component="DatabaseDialog"
            onContextMenu={preventBrowserMenu}
            data-uidex-theme={theme}
            style={explorerStyle(settings)}
            ref={ref}
            className={[
                surface,
                "uidex:p-0 uidex:w-[min(72rem,calc(100%_-_2rem))] uidex:max-h-[90dvh] uidex:backdrop:bg-[#10222f88] uidex:[&_[data-component=DatabaseExplorerView]]:flex uidex:[&_[data-component=DatabaseExplorerView]]:flex-col uidex:[&_[data-component=DatabaseExplorerView]]:flex-1 uidex:[&_[data-component=DatabaseExplorerView]]:min-h-0 uidex:[&_[data-component=DatabaseExplorerView]]:border-0 uidex:[&_[data-component=SidebarLayout]]:flex-1 uidex:[&_[data-component=SidebarLayout]]:min-h-0 uidex:border uidex:border-solid uidex:border-line",
                support.ok && "uidex:open:h-[85dvh] uidex:open:flex uidex:open:flex-col",
            ]
                .filter(Boolean)
                .join(" ")}
            aria-labelledby={title}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onPointerDown={(e) => {
                fromBackdrop.current = backdrop(e);
            }}
            onPointerUp={(e) => {
                if (fromBackdrop.current && backdrop(e)) onClose();
                fromBackdrop.current = false;
            }}
        >
            {open && (
                <>
                    <header className="uidex:flex uidex:items-center uidex:gap-[8px] uidex:py-[10px] uidex:px-[16px] uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]">
                        <h1
                            className="uidex:m-0 uidex:text-[1.15rem] uidex:font-[650] uidex:tracking-[-0.02em] uidex:mr-auto"
                            id={title}
                        >
                            Database
                        </h1>
                        <Tooltip />
                        {headerActions}
                        <IconButton label="Close" onClick={onClose}>
                            <CloseIcon />
                        </IconButton>
                    </header>
                    {support.ok ? (
                        <DatabaseExplorer {...props} />
                    ) : (
                        <p className="uidex:px-[16px]" role="alert">
                            {support.reason}
                        </p>
                    )}
                </>
            )}
        </dialog>
    );
}
