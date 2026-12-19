import { CompletionContext, type CompletionSource } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { expect, test } from "vitest";
import { formatSql, minifySql, statementRanges, postgresSupport } from "../src/sql.js";

test("formats whole PostgreSQL clauses and preserves literal and comment boundaries", () => {
    expect(formatSql("select id,name from customers where id=1")).toBe("SELECT id, name FROM customers WHERE id = 1");
    expect(
        formatSql(
            "select c.id,c.name,c.email,count(o.id) as orders,sum(o.total) as spent from customers c left join orders o on o.customer_id=c.id where c.created_at > now() - interval '30 days' group by c.id,c.name,c.email order by spent desc limit 20",
        ),
    ).toBe(
        "SELECT c.id, c.name, c.email, COUNT(o.id) AS orders, SUM(o.total) AS spent\nFROM customers c LEFT JOIN orders o ON o.customer_id = c.id\nWHERE c.created_at > NOW() - INTERVAL '30 days'\nGROUP BY c.id, c.name, c.email\nORDER BY spent DESC\nLIMIT 20",
    );
    expect(formatSql("select $name,:1,$1,:name")).toBe("SELECT $name, :1, $1, :name");
    expect(formatSql("select 'a'\n'b'")).toMatch(/'a'\s*\n\s*'b'/);
    expect(formatSql("select $$one\n   two$$ -- keep\nfrom t")).toContain("$$one\n   two$$ -- keep\n");
    expect(() => formatSql("SELEC FROM (")).toThrow();
});

test("minifies SQL whitespace while preserving PostgreSQL token boundaries and literal contents", () => {
    const body = "$函$hello;\n  '' $tag$ $函$";
    const escaped = String.raw`E'one\'  two'` + "\n" + String.raw`'three\';  four'`;
    const comment = "/* outer /* inner */ ;  text */";
    const quoted = '"a"";  b"';
    const input = `  select  foo$$,  ${body},\n  ${escaped},  ${quoted}   ${comment}\n from t -- query;  note\n where x -  -1 >  2; `;
    expect(minifySql(input)).toBe(
        `select foo$$, ${body}, ${escaped}, ${quoted} ${comment} from t -- query;  note\nwhere x - -1 > 2;`,
    );
    const script = input + " select 2;";
    expect(statementRanges(script).map((r) => script.slice(r.from, r.to))).toEqual([input.trim(), "select 2;"]);
    expect(minifySql("select  'a'\n  -- keep\n  'b'")).toBe("select 'a'\n-- keep\n'b'");
});

test("recovers after an unfinished expression and preserves SQL bodies with internal semicolons", () => {
    const parts = [
        "SELECT begin atomic;",
        "SELECT (1;",
        "CREATE FUNCTION f() RETURNS int LANGUAGE SQL BEGIN ATOMIC SELECT CASE WHEN true THEN 1 END; END;",
        "CREATE RULE r AS ON INSERT TO t DO INSTEAD (UPDATE t SET a=1; SELECT 2);",
        "SELECT $tag$a;b$tag$;",
        "/* unclosed /* inner */",
    ];
    const text = parts.join("\n");
    expect(statementRanges(text).map(({ from, to }) => text.slice(from, to))).toEqual(parts);
});

function catalogSuggestions(extension: ReturnType<typeof postgresSupport>) {
    return async (doc: string, pos = doc.length) => {
        const state = EditorState.create({ doc, extensions: extension });
        const context = new CompletionContext(state, pos, true);
        const sources = state.languageDataAt<CompletionSource>("autocomplete", pos);
        const results = await Promise.all(sources.map((source) => Promise.resolve(source(context))));
        return results.flatMap((r) => r?.options ?? []);
    };
}

test("flat catalog completion offers unqualified tables, columns and routines", async () => {
    const suggestions = catalogSuggestions(
        postgresSupport(
            [{ table: "orders", column: "order_id", dataType: "integer", nullable: false }],
            [],
            [{ name: "order_count", kind: "function", arguments: "", resultType: "integer" }],
        ),
    );
    const tables = await suggestions("SELECT * FROM ord");
    expect(tables).toContainEqual(expect.objectContaining({ label: "orders", apply: "orders" }));
    expect(tables).not.toContainEqual(expect.objectContaining({ detail: "schema" }));
    expect(await suggestions("SELECT ord FROM orders", 10)).toContainEqual(
        expect.objectContaining({ label: "order_id" }),
    );
    expect(await suggestions("SELECT ord")).toContainEqual(
        expect.objectContaining({ label: "order_count", apply: "order_count" }),
    );
});

test("catalog completion preserves names, quotes and scopes while ranking system objects below user tables", async () => {
    const column = (schema: string, table: string, name: string, kind = "table") => ({
        schema,
        table,
        column: name,
        kind,
        dataType: "text",
        nullable: true,
    });
    const extension = postgresSupport(
        [
            column("public", "customers", "customer_name"),
            column("public", "pg_class", "user_column"),
            column("sales", "Order.Events", 'Order"Date', "view"),
            column("sales", "order", "value"),
        ],
        [
            column("pg_catalog", "pg_class", "relname"),
            column("pg_catalog", "pg_type", "typname"),
            column("information_schema", "columns", "column_name", "view"),
        ],
        [{ name: "customer_score", schema: "sales", kind: "function", arguments: "integer", resultType: "integer" }],
    );
    const suggestions = catalogSuggestions(extension);
    expect(await suggestions("SELECT cus FROM customers", 10)).toContainEqual(
        expect.objectContaining({ label: "customer_name", detail: "text" }),
    );
    expect(await suggestions("SELECT sales.cus")).toContainEqual(
        expect.objectContaining({ label: "customer_score", apply: "customer_score" }),
    );
    expect(await suggestions("SELECT cus")).toContainEqual(
        expect.objectContaining({ label: "customer_score", apply: "sales.customer_score" }),
    );
    expect(await suggestions("SELECT * FROM customers; SELECT cus")).not.toContainEqual(
        expect.objectContaining({ label: "customer_name" }),
    );
    const top = await suggestions("SELECT pg_");
    expect(top.filter((option) => option.label === "pg_class")).toEqual([expect.objectContaining({ detail: "table" })]);
    expect(top.find((option) => option.label === "pg_type")).toMatchObject({ detail: "pg_catalog table", boost: -5 });
    expect(
        (await suggestions("SELECT c.cus FROM customers c", 12)).find((option) => option.label === "customer_name"),
    ).toMatchObject({ detail: "text" });
    expect((await suggestions("SELECT sales.Or")).find((option) => option.label === "Order.Events")).toMatchObject({
        apply: '"Order.Events"',
        detail: "view",
    });
    expect((await suggestions("SELECT sales.ord")).find((option) => option.label === "order")).toMatchObject({
        apply: '"order"',
    });
    expect(
        (await suggestions('SELECT sales."Order.Events".Or')).find((option) => option.label === 'Order"Date'),
    ).toMatchObject({ apply: '"Order""Date"', detail: "text" });
    expect(
        (await suggestions('SELECT sales."Order.Events"."Or')).find((option) => option.label === 'Order"Date'),
    ).toMatchObject({ apply: 'Order""Date"' });
});
