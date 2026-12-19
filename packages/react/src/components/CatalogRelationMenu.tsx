import type { CatalogColumn } from "@uidex-kit/protocol";
import { ActionMenu, type MenuAction, type MenuPoint } from "./ActionMenu.js";
import { catalogScripts } from "./catalogScripts.js";

interface CatalogRelationMenuProps {
    columns: CatalogColumn[];
    point: MenuPoint;
    openTab: (sql: string) => void;
    browse: (() => void) | undefined;
    onClose: () => void;
    onCopyError: () => void;
}

export function CatalogRelationMenu({
    columns,
    point,
    openTab,
    browse,
    onClose,
    onCopyError,
}: CatalogRelationMenuProps) {
    const scripts = catalogScripts(columns);
    type Action = "browse" | "open" | keyof typeof scripts;
    const actions: MenuAction<Action>[] = [
        { value: "browse", label: "Browse data", disabled: !browse },
        { value: "open", label: "Open SQL in new tab", title: "Prepare a SELECT query without running it" },
        { value: "name", label: "Copy name", divider: true },
        ...(columns[0]?.schema ? [{ value: "qualified" as const, label: "Copy qualified name" }] : []),
        { value: "names", label: "Copy column names" },
        { value: "select", label: "Copy SELECT top 100", divider: true },
        { value: "count", label: "Copy COUNT" },
    ];
    if (scripts.create)
        actions.push({
            value: "create",
            label: "Copy CREATE TABLE template",
            title: "Includes visible columns, types, nullability and primary key only",
        });
    if (scripts.truncate) actions.push({ value: "truncate", label: "Copy TRUNCATE" });
    if (scripts.drop) actions.push({ value: "drop", label: "Copy DROP" });

    async function pick(action: Action) {
        if (action === "browse") {
            browse?.();
            return;
        }
        if (action === "open") {
            openTab(scripts.select);
            return;
        }
        const text = scripts[action];
        if (text === null) return;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            onCopyError();
        }
    }
    return (
        <div data-component="CatalogRelationMenu" className="uidex:contents">
            <ActionMenu
                point={point}
                label={scripts.qualified}
                actions={actions}
                onClose={onClose}
                onPick={(action) => void pick(action)}
            />
        </div>
    );
}
