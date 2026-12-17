import { expect, test } from "vitest";
import { catalogScripts } from "../src/components/catalogScripts.js";

const column = {
    schema: 'a"b',
    table: "order",
    column: "select",
    dataType: "integer",
    nullable: false,
    primaryKey: true,
};

test("catalog scripts quote identifiers and preserve composite keys and nullability", () => {
    const scripts = catalogScripts([
        column,
        { ...column, column: 'key"2' },
        { ...column, column: "amount", dataType: "numeric(8,2)", nullable: true, primaryKey: false },
    ]);
    expect(scripts.create).toBe(`CREATE TABLE "a""b"."order" (
    "select" integer NOT NULL,
    "key""2" integer NOT NULL,
    "amount" numeric(8,2),
    PRIMARY KEY ("select", "key""2")
);`);
    expect(scripts.select).toBe('SELECT * FROM "a""b"."order" LIMIT 100;');
    expect(scripts.truncate).toBe('TRUNCATE TABLE "a""b"."order";');
    expect(scripts.drop).toBe('DROP TABLE "a""b"."order";');
});

test("views only offer applicable scripts", () => {
    const scripts = catalogScripts([{ ...column, kind: "materialized view" }]);
    expect(scripts.create).toBeNull();
    expect(scripts.truncate).toBeNull();
    expect(scripts.drop).toBe('DROP MATERIALIZED VIEW "a""b"."order";');
});
