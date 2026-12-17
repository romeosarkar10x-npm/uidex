import { describe, expect, it } from "vitest";
import { formatCopy, type CopySource } from "../src/components/resultCopy.js";
import { resultTargets } from "../src/components/resultTargets.js";
import { sortRows } from "../src/components/resultSort.js";

const columns = ["a", "a", "a_2"].map((name) => ({ name, typeId: 25 }));
const sparse: CopySource = {
    columns,
    rows: [
        [null, 1, 'He said "hi"\there'],
        [true, 3, "O'Brien"],
    ],
    selected: new Set(["0:0", "0:2", "1:1"]),
    target: 'sales."Order Events"',
};

describe("copy result selections", () => {
    it("preserves sparse fields, raw types, reserved duplicate keys and full text", () => {
        expect(formatCopy(sparse, "cells").text).toBe('\t\t"He said ""hi""\there"\n\t3\t');
        expect(formatCopy(sparse, "headers").text).toBe("a\ta\ta_2\n" + formatCopy(sparse, "cells").text);
        expect(formatCopy(sparse, "csv").text).toBe('a,a,a_2\n,,"He said ""hi""\there"\n,3,');
        expect(JSON.parse(formatCopy(sparse, "json").text)).toEqual([
            { a: null, a_2: 'He said "hi"\there' },
            { a_3: 3 },
        ]);
        expect(formatCopy(sparse, "sql").text).toBe(
            `INSERT INTO sales."Order Events" (a, a, a_2) VALUES (NULL, DEFAULT, 'He said "hi"\there');\nINSERT INTO sales."Order Events" (a, a, a_2) VALUES (DEFAULT, 3, DEFAULT);`,
        );
        const single = { ...sparse, selected: new Set(["1:2"]) };
        expect(formatCopy(single, "rows").text).toBe("true\t3\tO'Brien");
        expect(formatCopy(single, "columns").text).toBe('"He said ""hi""\there"\nO\'Brien');
        expect(formatCopy(single, "names").text).toBe("a_2");
        expect(formatCopy(single, "sql").text).toContain("'O''Brien'");
        expect(formatCopy({ ...sparse, selected: new Set(["0:2"]) }, "cells").text).toBe('He said "hi"\there');
    });
    it("decodes PostgreSQL JSON, multidimensional arrays and lossless numeric wrappers", () => {
        const source: CopySource = {
            columns: [
                { name: "json", typeId: 3802 },
                { name: "arr", typeId: 1007 },
                { name: "big", typeId: 20 },
            ],
            rows: [['{"x":true}', "{{1,NULL},{2,3}}", { type: "bigint", value: "9007199254740993" }]],
            selected: new Set(["0:0", "0:1", "0:2"]),
            target: null,
        };
        expect(JSON.parse(formatCopy(source, "json").text)).toEqual([
            {
                json: { x: true },
                arr: [
                    [1, null],
                    [2, 3],
                ],
                big: "9007199254740993",
            },
        ]);
        expect(formatCopy(source, "sql").text).toBe(
            `INSERT INTO table_name (json, arr, big) VALUES ('{"x":true}', '{{1,NULL},{2,3}}', 9007199254740993);`,
        );
        for (const [column, text] of ['{"x":true}', "{{1,NULL},{2,3}}", "9007199254740993"].entries()) {
            expect(formatCopy({ ...source, selected: new Set(["0:" + String(column)]) }, "cells").text).toBe(text);
        }
    });
});

describe("identify INSERT targets from the SQL actually run", () => {
    it.each([
        ["SELECT 'join; from' AS t FROM /* comment */ public.orders WHERE x IN (1, 2)", "public.orders"],
        ['SELECT count(*) FROM "Order ""History"""', '"Order ""History"""'],
        ['TABLE ONLY "my schema".t', '"my schema".t'],
        ["INSERT INTO t(a) VALUES (1) RETURNING *", "t"],
        ["UPDATE ONLY s.t SET a=2 RETURNING *", "s.t"],
        ["DELETE FROM ONLY s.t RETURNING *", "s.t"],
        ["SELECT * FROM a JOIN b USING (id)", null],
        ["SELECT * FROM a, b", null],
        ["SELECT * FROM generate_series(1,2)", null],
        ["SELECT * FROM a WHERE x IN (SELECT x FROM b)", null],
        ["SELECT * FROM a WHERE x IN (TABLE b)", null],
        ["SELECT * FROM a UNION TABLE b", null],
    ])("resolves %s", (sql, target) => {
        expect(resultTargets(sql, 1)).toEqual([target]);
    });
    it("matches script results by statement position and rejects count mismatches", () => {
        const sql = "SELECT $$a;b$$ FROM a; -- ;\n UPDATE b SET x=2; TABLE c;";
        expect(resultTargets(sql, 3)).toEqual(["a", "b", "c"]);
        expect(resultTargets(sql, 2)).toEqual([null, null]);
    });
});

it("sorts numeric text stably including NaN, infinity, ties and nulls", () => {
    const rows = [["10.50"], [null], ["NaN"], ["9.99"], ["10.5"], ["Infinity"]];
    expect(sortRows(rows, { column: 0, direction: "ascending" })).toEqual([3, 0, 4, 5, 2, 1]);
    expect(sortRows(rows, { column: 0, direction: "descending" })).toEqual([2, 5, 0, 4, 3, 1]);
    expect(sortRows(rows, null)).toEqual([0, 1, 2, 3, 4, 5]);
});
