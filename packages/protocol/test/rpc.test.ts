import { expect, test } from "vitest";
import { errorResponse, wireErrorDataSchema } from "../src/index.js";

test("SQLSTATE is optional and independent of the JSON-RPC error code", () => {
    const legacy = errorResponse(1, "database", "Lock unavailable").error;
    expect(legacy.data).toStrictEqual({ kind: "database" });
    expect(wireErrorDataSchema.parse(legacy.data)).toEqual(legacy.data);
    const error = errorResponse(1, "database", "Lock unavailable", true, 12, "55P03").error;
    expect(error.code).toBe(legacy.code);
    expect(wireErrorDataSchema.parse(error.data)).toEqual({
        kind: "database",
        rolledBack: true,
        position: 12,
        sqlState: "55P03",
    });
});

test.each(["55p03", "1234", "EPIPE!", "ECONNRESET", "42 01", 40001, null])(
    "rejects invalid SQLSTATE %j",
    (sqlState) => {
        expect(wireErrorDataSchema.safeParse({ kind: "database", sqlState }).success).toBe(false);
    },
);
