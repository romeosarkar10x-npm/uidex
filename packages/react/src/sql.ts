import { PostgreSQL, sql, schemaCompletionSource, type SQLNamespace } from "@codemirror/lang-sql";
import type { Completion, CompletionContext } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { CatalogColumn, CatalogRoutine } from "@uidex-kit/protocol";
import { formatDialect, postgresql } from "sql-formatter";

// CodeMirror's highlighting tokenizer splits identifiers at internal dollar signs and
// doesn't carry E-string escaping across PostgreSQL's newline-separated continuations.
function* sqlTokens(input: string) {
    const tokens =
        /[ \t\f\r\n]+|--[^\r\n]*|\/\*|[eE]'|'|"|\$(?:[A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)?\$|[A-Za-z_\u0080-\uFFFF][\w$\u0080-\uFFFF]*|[\s\S]/g;

    let previousString = false;
    let escapeString = false;
    for (let match; (match = tokens.exec(input));) {
        const token = match[0];
        let kind: "space" | "lineComment" | "blockComment" | "string" | "token" = "token";
        if (/^[ \t\f\r\n]/.test(token)) kind = "space";
        else if (token.startsWith("--")) kind = "lineComment";
        else if (token === "/*") {
            kind = "blockComment";
            const delimiters = /\/\*|\*\//g;
            delimiters.lastIndex = tokens.lastIndex;
            let depth = 1;
            while (depth) {
                const delimiter = delimiters.exec(input);
                if (!delimiter) break;
                depth += delimiter[0] === "/*" ? 1 : -1;
            }
            tokens.lastIndex = depth ? input.length : delimiters.lastIndex;
            if (depth) kind = "token"; // An unterminated comment is itself a syntax error.
        } else if (token.endsWith("'") || token === '"') {
            const quote = token.at(-1);
            escapeString = token.length === 2 || (token === "'" && previousString && escapeString);
            let i = tokens.lastIndex;
            while (i < input.length) {
                const char = input[i++];
                if (char === "\\" && escapeString) i++;
                else if (char === quote) {
                    if (input[i] !== quote) break;
                    i++;
                }
            }
            tokens.lastIndex = Math.min(i, input.length);
            previousString = quote === "'";
            if (previousString) kind = "string";
        } else {
            previousString = false;
            escapeString = false;
            if (token.length > 1 && token.startsWith("$")) {
                const end = input.indexOf(token, tokens.lastIndex);
                tokens.lastIndex = end < 0 ? input.length : end + token.length;
            }
        }
        yield { kind, from: match.index, to: tokens.lastIndex, text: input.slice(match.index, tokens.lastIndex) };
    }
}

export function statementRanges(text: string) {
    const ranges: { from: number; to: number }[] = [];
    let from: number | undefined;
    let previous = "";
    let createPrefix = false;
    let definition: "routine" | "rule" | undefined;
    let atomicDepth = 0;
    let ruleDepth = 0;
    for (const token of sqlTokens(text)) {
        if (token.kind !== "token" && token.kind !== "string") continue;
        // SQL routine bodies and CREATE RULE action lists can contain real statement
        // terminators. An unfinished ordinary expression must not swallow the next query.
        const word = token.text.toUpperCase();
        if (from === undefined) {
            createPrefix = word === "CREATE";
            definition = undefined;
        } else if (createPrefix && word !== "OR" && word !== "REPLACE") {
            if (word === "FUNCTION" || word === "PROCEDURE") definition = "routine";
            if (word === "RULE") definition = "rule";
            createPrefix = false;
        }
        if (definition === "routine") {
            if ((previous === "BEGIN" && word === "ATOMIC") || (atomicDepth && word === "CASE")) atomicDepth++;
            else if (atomicDepth && word === "END") atomicDepth--;
        }
        if (definition === "rule") {
            if (word === "(" && (ruleDepth || ["DO", "INSTEAD", "ALSO"].includes(previous))) ruleDepth++;
            else if (ruleDepth && word === ")") ruleDepth--;
        }
        previous = word;
        if (token.text === ";" && !atomicDepth && !ruleDepth) {
            if (from !== undefined) ranges.push({ from, to: token.to });
            from = undefined;
            continue;
        }
        from ??= token.from;
    }
    if (from !== undefined) ranges.push({ from, to: text.length });
    return ranges;
}

// Keep separators between operators, line endings after line comments, and newlines
// that PostgreSQL uses to concatenate consecutive single-quoted literals.
export function minifySql(input: string) {
    const output: string[] = [];
    let previousString = false;
    let lineComment = false;
    for (const token of sqlTokens(input)) {
        if (token.kind === "space") {
            if (token.from === 0 || token.to === input.length) continue;
            const mayContinue =
                previousString &&
                (input[token.to] === "'" || input.startsWith("/*", token.to) || input.startsWith("--", token.to));
            output.push((lineComment || mayContinue) && /[\r\n]/.test(token.text) ? "\n" : " ");
        } else {
            output.push(token.text);
            lineComment = token.kind === "lineComment";
            if (!lineComment && token.kind !== "blockComment") previousString = token.kind === "string";
        }
    }
    return output.join("");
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

export function postgresSupport(
    catalog: readonly CatalogColumn[],
    builtIns: readonly CatalogColumn[],
    routines: readonly CatalogRoutine[] = [],
) {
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
        const { table, column, dataType, kind = "table" } = row;
        const schema = row.schema ?? "";
        const boost = builtin ? -5 : 5;
        const schemaKey = schema.replaceAll(".", "\\.");
        let children = tables.get(schema);
        if (!children) {
            children = Object.create(null) as Record<string, Relation>;
            tables.set(schema, children);
            if (schema) namespace[schemaKey] = { self: completion(schema, "schema", boost), children };
        }
        const key = table.replaceAll(".", "\\.");
        let relation = children[key];
        if (!relation) {
            const self = completion(table, kind, boost);
            relation = { self, children: [] };
            children[key] = relation;
            if (!schema) {
                namespace[key] = relation;
                tableOptions.push(self);
            } else if (schema !== "public") {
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
    function identifier(raw: string) {
        return raw.startsWith('"') ? raw.slice(1, -1).replaceAll('""', '"') : raw.toLowerCase();
    }
    function completeExpression(context: CompletionContext) {
        const { state, pos } = context;
        const node = syntaxTree(state).resolveInner(pos, -1);
        if (/Comment|String|QuotedIdentifier/.test(node.name)) return null;
        const prefix = context.matchBefore(/[\p{L}\p{N}_$]*$/u);
        const from = prefix?.from ?? pos;
        if (!context.explicit && from === pos && node.name !== ".") return null;
        const qualified = state.sliceDoc(Math.max(0, from - 1), from) === ".";
        const path = qualified && node.parent?.name === "CompositeIdentifier" ? node.parent.firstChild : null;
        const schema = path ? identifier(state.sliceDoc(path.from, path.to)) : undefined;
        const options: Completion[] = [];
        for (const routine of routines) {
            if (qualified && schema !== routine.schema) continue;
            options.push({
                label: routine.name,
                type: "function",
                detail: routine.kind + " (" + routine.arguments + ")",
                apply:
                    (qualified || !routine.schema || routine.schema === "public" ? "" : quote(routine.schema) + ".") +
                    quote(routine.name),
            });
        }
        if (!qualified) {
            let scope = node.parent;
            while (scope && scope.name !== "Statement" && scope.name !== "Parens") scope = scope.parent;
            for (let child = scope?.firstChild; child; child = child.nextSibling) {
                if (
                    child.name !== "Keyword" ||
                    !/^(from|join|update|into)$/i.test(state.sliceDoc(child.from, child.to))
                )
                    continue;
                let target = child.nextSibling;
                while (target?.name.endsWith("Comment")) target = target.nextSibling;
                if (!target || !target.name.endsWith("Identifier")) continue;
                const first = target.firstChild ?? target;
                const last = target.lastChild ?? target;
                const schema =
                    target.name === "CompositeIdentifier"
                        ? identifier(state.sliceDoc(first.from, first.to))
                        : tables.has("")
                          ? ""
                          : "public";
                const name = identifier(state.sliceDoc(last.from, last.to)).replaceAll(".", "\\.");
                const relation = tables.get(schema)?.[name];
                if (relation) options.push(...relation.children);
            }
        }
        return options.length ? { from, options, validFor: /^[\p{L}\p{N}_$]*$/u } : null;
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
        PostgreSQL.language.data.of({ autocomplete: completeExpression }),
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
