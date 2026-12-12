import { PostgreSQL, sql, schemaCompletionSource, type SQLNamespace } from "@codemirror/lang-sql";
import type { Completion, CompletionContext } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { CatalogColumn } from "@uidex-kit/protocol";
import { formatDialect, postgresql } from "sql-formatter";

export function statementRanges(text: string) {
    const ranges: { from: number; to: number }[] = [];
    for (let node = PostgreSQL.language.parser.parse(text).topNode.firstChild; node; node = node.nextSibling) {
        if (node.name === "Statement" && /[^;\s]/.test(text.slice(node.from, node.to))) {
            ranges.push({ from: node.from, to: node.lastChild?.name === ";" ? node.to : text.length });
        }
    }
    return ranges;
}

// PostgreSQL 17 quote_ident quotes keywords outside the unreserved category in pg_get_keywords().
const keywords = new Set(
    [
        "all analyse analyze and any array as asc asymmetric authorization between bigint binary bit boolean",
        "both case cast char character check coalesce collate collation column concurrently constraint create",
        "cross current_catalog current_date current_role current_schema current_time current_timestamp",
        "current_user dec decimal default deferrable desc distinct do else end except exists extract false",
        "fetch float for foreign freeze from full grant greatest group grouping having ilike in initially",
        "inner inout int integer intersect interval into is isnull join json json_array json_arrayagg",
        "json_exists json_object json_objectagg json_query json_scalar json_serialize json_table json_value",
        "lateral leading least left like limit localtime localtimestamp merge_action national natural nchar",
        "none normalize not notnull null nullif numeric offset on only or order out outer overlaps overlay",
        "placing position precision primary real references returning right row select session_user setof",
        "similar smallint some substring symmetric system_user table tablesample then time timestamp to",
        "trailing treat trim true union unique user using values varchar variadic verbose when where window",
        "with xmlattributes xmlconcat xmlelement xmlexists xmlforest xmlnamespaces xmlparse xmlpi xmlroot",
        "xmlserialize xmltable",
    ]
        .join(" ")
        .split(" "),
);

function quote(name: string) {
    return /^[a-z_][a-z0-9_]*$/.test(name) && !keywords.has(name) ? name : '"' + name.replaceAll('"', '""') + '"';
}

export function postgresSupport(catalog: readonly CatalogColumn[], builtIns: readonly CatalogColumn[]) {
    const namespace = Object.create(null) as Record<string, SQLNamespace>;
    const storedName = Symbol("catalog identifier");
    function completion(label: string, detail: string, boost: number) {
        return { label, [storedName]: label, apply: quote(label), detail, boost };
    }
    type Relation = { self: Completion; children: Completion[] };
    const tables = new Map<string, Record<string, Relation>>();
    const tableOptions: Completion[] = [];
    const publicNames = new Set(catalog.filter((row) => row.schema === "public").map((row) => row.table));
    function add(row: CatalogColumn, builtin: boolean) {
        const { schema, table, column, dataType, kind = "table" } = row;
        const boost = builtin ? -5 : 5;
        const schemaKey = schema.replaceAll(".", "\\.");
        let children = tables.get(schema);
        if (!children) {
            children = Object.create(null) as Record<string, Relation>;
            tables.set(schema, children);
            namespace[schemaKey] = { self: completion(schema, "schema", boost), children };
        }
        const key = table.replaceAll(".", "\\.");
        let relation = children[key];
        if (!relation) {
            const self = completion(table, kind, boost);
            relation = { self, children: [] };
            children[key] = relation;
            if (schema !== "public") {
                if (schema === "pg_catalog" && !publicNames.has(table)) {
                    const alias = { ...self, detail: "pg_catalog " + kind };
                    namespace[key] ??= { self: alias, children: relation.children };
                    tableOptions.push(alias);
                } else if (!builtin) {
                    tableOptions.push({
                        ...self,
                        apply: quote(schema) + "." + quote(table),
                        detail: schema + " " + kind,
                    });
                }
            } else tableOptions.push(self);
        }
        relation.children.push(completion(column, dataType, boost));
    }
    for (const row of catalog) add(row, false);
    for (const row of builtIns) add(row, true);
    // At a relation clause, also offer qualified tables from outside the default schema.
    function completeTable(context: CompletionContext) {
        const from = context.matchBefore(/[\p{L}\p{N}_$]*$/u)?.from ?? context.pos;
        const before = context.state.sliceDoc(Math.max(0, from - 512), from);
        const clause = /\b(?:FROM|JOIN|UPDATE|INTO)\s+$/i.exec(before);
        if (!clause) return null;
        const start = from - clause[0].length;
        const token = syntaxTree(context.state).resolveInner(start, 1);
        if (token.name !== "Keyword" || token.from !== start) return null;
        return { from, options: tableOptions, validFor: /^[\p{L}\p{N}_$]*$/u };
    }
    const schemaSource = schemaCompletionSource({ dialect: PostgreSQL, schema: namespace, defaultSchema: "public" });
    async function completeIdentifier(context: CompletionContext) {
        const result = await schemaSource(context);
        if (!result || context.state.sliceDoc(result.from, result.from + 1) !== '"') return result;
        // The namespace source wraps labels in quotes but drops custom insertion text in a quoted prefix.
        return {
            ...result,
            from: result.from + 1,
            options: result.options.map((option) => {
                const name = (option as Completion & { [storedName]?: string })[storedName];
                return name === undefined
                    ? option
                    : { ...option, label: name, apply: name.replaceAll('"', '""') + '"' };
            }),
        };
    }
    return [
        sql({ dialect: PostgreSQL, upperCaseKeywords: true }),
        PostgreSQL.language.data.of({ autocomplete: completeIdentifier }),
        PostgreSQL.language.data.of({ autocomplete: completeTable }),
    ];
}

// PostgreSQL concatenates consecutive single-quoted literals only across a newline.
function literalContinuations(sqlText: string) {
    const positions: { from: number; to: number; continued: boolean }[] = [];
    let last = -1;
    PostgreSQL.language.parser.parse(sqlText).iterate({
        enter(node) {
            if (node.name !== "String") return;
            const gap = last < 0 ? "" : sqlText.slice(last, node.from);
            positions.push({ from: last, to: node.from, continued: /^[\s]*\n[\s]*$/.test(gap) });
            last = node.to;
        },
    });
    return positions;
}

export function formatSql(input: string) {
    let formatted = formatDialect(input, {
        dialect: postgresql,
        keywordCase: "upper",
        functionCase: "upper",
        dataTypeCase: "upper",
        tabWidth: 4,
        expressionWidth: 100,
        paramTypes: { named: ["$", ":"], numbered: ["$", ":"] },
    });
    const continuations = literalContinuations(input);
    const boundaries = new Set<number>();
    if (continuations.some((position) => position.continued)) {
        const tokens = literalContinuations(formatted);
        for (let i = tokens.length - 1; i >= 0; i--) {
            const gap = tokens[i];
            if (!gap) continue;
            if (continuations[i]?.continued && gap.from >= 0 && /^\s*$/.test(formatted.slice(gap.from, gap.to)))
                formatted = formatted.slice(0, gap.from) + "\n    " + formatted.slice(gap.to);
        }
        for (const token of literalContinuations(formatted)) if (token.continued) boundaries.add(token.to);
    }
    const protectedLines = new Set<number>();
    const lines = formatted.split("\n");
    let line = 0,
        lineEnd = lines[0]?.length ?? 0;
    function lineAt(position: number) {
        while (lineEnd < position && line < lines.length - 1) lineEnd += 1 + (lines[++line]?.length ?? 0);
        return line;
    }
    PostgreSQL.language.parser.parse(formatted).iterate({
        enter(node) {
            if (!["String", "QuotedIdentifier", "LineComment", "BlockComment"].includes(node.name)) return;
            const first = lineAt(node.from),
                last = lineAt(node.to - 1);
            if (first !== last || node.name.endsWith("Comment") || boundaries.has(node.from))
                for (let n = first; n <= last; n++) protectedLines.add(n);
        },
    });
    function collapse(group: string[]) {
        if (group.length < 2) return group;
        const joined = group.map((value, index) => (index ? value.trimStart() : value)).join(" ");
        return joined.length <= 100 ? [joined] : group;
    }
    const output: string[] = [];
    let clause: string[] = [],
        statement: string[] = [];
    function endClause() {
        statement.push(...collapse(clause));
        clause = [];
    }
    function endStatement() {
        endClause();
        output.push(...collapse(statement));
        statement = [];
    }
    for (const [number, value] of lines.entries()) {
        if (!value.trim() || protectedLines.has(number)) {
            endStatement();
            output.push(value);
        } else {
            if (!value.startsWith(" ")) endClause();
            clause.push(value);
        }
    }
    endStatement();
    return output.join("\n");
}
