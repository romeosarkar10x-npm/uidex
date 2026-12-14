import { linter, lintKeymap, type Diagnostic } from "@codemirror/lint";
import { keymap } from "@codemirror/view";
import { MAX_SCRIPT_STATEMENTS, type Reply } from "@uidex-kit/protocol";
import type { Explorer } from "../store.js";
import { statementList } from "./sqlEditorExtensions.js";

type SyntaxError = Reply<"query.checkSyntax">[number];

export function sqlDiagnostics(explorer: Explorer, connection: Reply<"connection.open"> | null) {
    if (!connection?.capabilities.syntaxDiagnostics) return [];
    let cache = new Map<string, SyntaxError | null>();
    return [
        keymap.of(lintKeymap),
        linter(
            async (view) => {
                const { state } = view;
                const ranges = state.field(statementList);
                const statements = ranges.map(({ from, to }) => state.sliceDoc(from, to));
                const checked = new Map<string, SyntaxError | null>();
                const pending: string[] = [];
                for (const sql of new Set(statements)) {
                    const known = cache.get(sql);
                    if (known !== undefined) checked.set(sql, known);
                    else if (sql.length <= 256_000) pending.push(sql);
                }
                for (let i = 0; i < pending.length;) {
                    const batch: string[] = [];
                    let size = 0;
                    while (i < pending.length && batch.length < MAX_SCRIPT_STATEMENTS) {
                        const sql = pending[i];
                        if (sql === undefined) break;
                        if (size + sql.length > 256_000) break;
                        size += sql.length;
                        batch.push(sql);
                        i++;
                    }
                    const errors = await explorer.checkSyntax(connection, batch);
                    if (view.state.doc !== state.doc || explorer.store.getState().connection !== connection) return [];
                    if (errors) {
                        for (const sql of batch) checked.set(sql, null);
                        for (const error of errors) {
                            const sql = batch[error.statement];
                            if (sql !== undefined) checked.set(sql, error);
                        }
                    }
                }
                cache = checked;
                const diagnostics: Diagnostic[] = [];
                for (const [i, sql] of statements.entries()) {
                    const problem = checked.get(sql);
                    const range = ranges[i];
                    if (!range || problem === null) continue;
                    if (problem === undefined) {
                        diagnostics.push({
                            from: range.from,
                            to: range.from + 1,
                            severity: "warning",
                            source: `Statement ${String(i + 1)}`,
                            message:
                                sql.length > 256_000
                                    ? "Statement exceeds the syntax checker’s 256,000-character limit."
                                    : "Syntax check unavailable.",
                        });
                        continue;
                    }
                    const chars = Array.from(sql);
                    const index = Math.min(problem.offset, chars.length - 1);
                    const from = range.from + chars.slice(0, index).join("").length;
                    diagnostics.push({
                        from,
                        to: from + (chars[index]?.length ?? 0),
                        severity: "error",
                        source: `Statement ${String(i + 1)}`,
                        message: problem.message,
                    });
                }
                return diagnostics;
            },
            { delay: 350 },
        ),
    ];
}
