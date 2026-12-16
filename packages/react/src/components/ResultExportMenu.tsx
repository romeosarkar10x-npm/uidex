import { useCallback, useEffect, useRef, useState } from "react";
import { ActionMenu, type MenuPoint } from "./ActionMenu.js";
import type { ResultGridProps } from "./ResultGrid.js";
import { exportFormats, serializeResult, type ExportFormat } from "./resultExport.js";

const formats = (Object.keys(exportFormats) as ExportFormat[]).map((value) => ({
    value,
    label: exportFormats[value][0],
}));

export function ResultExportMenu({ data, offset = 0, exportRows, target }: ResultGridProps) {
    const [point, setPoint] = useState<MenuPoint | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const trigger = useRef<HTMLButtonElement>(null);
    const request = useRef<AbortController | null>(null);
    const source = exportRows ?? data.rows;
    useEffect(() => {
        setBusy(false);
        setError("");
        return () => {
            request.current?.abort();
            request.current = null;
        };
    }, [source]);
    const close = useCallback(() => {
        setPoint(null);
        trigger.current?.focus({ preventScroll: true });
    }, []);
    const partial = !exportRows && (data.done === false || offset > 0);
    const label = data.truncated
        ? `Export first ${String(data.rows.length)} rows`
        : partial
          ? "Export page"
          : "Export result";
    async function download(format: ExportFormat) {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError("");
        try {
            const blob = await serializeResult(
                format,
                data.columns,
                exportRows ?? (() => [data.rows]),
                controller.signal,
                target,
            );
            controller.signal.throwIfAborted();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download =
                (data.truncated ? "result-preview" : partial ? "result-page" : "result") +
                "." +
                exportFormats[format][2];
            link.click();
            window.setTimeout(() => {
                URL.revokeObjectURL(url);
            }, 1000);
        } catch (cause) {
            if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Export failed.");
        } finally {
            if (request.current === controller) {
                request.current = null;
                setBusy(false);
            }
        }
    }
    return (
        <div data-component="ResultExportMenu" className="uidex:flex uidex:flex-wrap uidex:items-center uidex:gap-2">
            <button
                type="button"
                ref={trigger}
                aria-haspopup="menu"
                aria-expanded={!!point}
                disabled={busy}
                className="uidex:rounded-none uidex:px-2 uidex:py-0.5 uidex:text-xs uidex:font-semibold uidex:text-accent uidex:bg-surface uidex:border uidex:border-solid uidex:border-line uidex:cursor-pointer uidex:hover:bg-soft"
                onClick={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    setPoint({ x: box.left, y: box.bottom });
                }}
            >
                {busy ? "Exporting…" : label}
            </button>
            {point && (
                <ActionMenu
                    point={point}
                    label="Export format"
                    actions={formats}
                    onClose={close}
                    onPick={(format) => void download(format)}
                />
            )}
            {error && <span role="alert">{error}</span>}
        </div>
    );
}
