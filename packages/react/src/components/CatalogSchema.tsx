import type { CatalogColumn, CatalogRoutine } from "@uidex-kit/protocol";
import { CatalogRelation } from "./CatalogRelation.js";

type CatalogObject = { kind: string; name: string; columns: CatalogColumn[] } | CatalogRoutine;
interface Schema {
    name: string;
    objects: CatalogObject[];
}

export function groupCatalog(columns: CatalogColumn[], routines: CatalogRoutine[], supportsSchemas: boolean): Schema[] {
    const schemas = new Map<string, Schema>();
    function schema(namespace: string | undefined) {
        const name = supportsSchemas && namespace ? namespace : "";
        let group = schemas.get(name);
        if (!group) {
            group = { name, objects: [] };
            schemas.set(name, group);
        }
        return group;
    }
    const relations = new Map<string, CatalogColumn[]>();
    for (const column of columns) {
        const key = JSON.stringify([column.schema, column.table]);
        let list = relations.get(key);
        if (!list) {
            list = [];
            relations.set(key, list);
            schema(column.schema).objects.push({ name: column.table, kind: column.kind ?? "table", columns: list });
        }
        list.push(column);
    }
    for (const routine of routines) schema(routine.schema).objects.push(routine);
    return Array.from(schemas.values());
}

const groupNames: Record<string, string> = {
    table: "Tables",
    view: "Views",
    "materialized view": "Materialized views",
    "foreign table": "Foreign tables",
    function: "Functions",
    procedure: "Procedures",
    aggregate: "Aggregates",
    "window function": "Window functions",
};

export function CatalogSchema({
    schema,
    heading,
    expanded,
    toggle,
    openTab,
    browseData,
}: {
    schema: Schema;
    heading: boolean;
    expanded: Set<string>;
    toggle: (key: string) => void;
    openTab: (sql: string) => void;
    browseData: ((relation: CatalogColumn) => void) | undefined;
}) {
    const groups = new Map<string, CatalogObject[]>();
    for (const obj of schema.objects) {
        const group = groups.get(obj.kind);
        if (group) group.push(obj);
        else groups.set(obj.kind, [obj]);
    }
    return (
        <section data-component="CatalogSchema" aria-label={schema.name ? "Schema " + schema.name : undefined}>
            {heading && (
                <h3 className="uidex:m-0 uidex:py-[4px] uidex:px-[6px] uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-[18px] uidex:wrap-anywhere">
                    {schema.name}
                </h3>
            )}
            {Array.from(groups, ([kind, objects]) => (
                <section key={kind} aria-label={groupNames[kind] ?? kind}>
                    <h4 className="uidex:m-0 uidex:uppercase uidex:text-[11px] uidex:tracking-[0.08em] uidex:text-muted uidex:px-[6px] uidex:py-[4px] uidex:leading-[18px]">
                        {groupNames[kind] ?? kind} <span className="uidex:ml-[4px]">{objects.length}</span>
                    </h4>
                    {objects.map((obj) => {
                        if ("columns" in obj) {
                            const id = JSON.stringify([obj.columns[0]?.schema, obj.name]);
                            return (
                                <CatalogRelation
                                    key={id}
                                    name={obj.name}
                                    cols={obj.columns}
                                    open={expanded.has(id)}
                                    onToggle={() => {
                                        toggle(id);
                                    }}
                                    openTab={openTab}
                                    browseData={browseData}
                                />
                            );
                        }
                        const signature = obj.name + "(" + obj.arguments + ")";
                        return (
                            <div
                                key={JSON.stringify([obj.schema, signature])}
                                className="uidex:flex uidex:items-center uidex:min-h-[var(--uidex-catalog-height,26px)] uidex:gap-1 uidex:px-[6px] uidex:font-code uidex:text-[length:calc(var(--uidex-font-size,14px)-1px)] uidex:leading-[18px]"
                                data-uidex-tip={obj.resultType ? signature + "\n→ " + obj.resultType : signature}
                            >
                                <span className="uidex:block uidex:truncate">{signature}</span>
                                {obj.resultType && (
                                    <small className="uidex:truncate uidex:ml-auto uidex:max-w-1/2 uidex:text-[12px] uidex:text-muted">
                                        {obj.resultType}
                                    </small>
                                )}
                            </div>
                        );
                    })}
                </section>
            ))}
        </section>
    );
}
