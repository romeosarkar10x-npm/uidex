import { expect, test } from "vitest";
import { PROTOCOL_VERSION, protocolVersionSchema } from "../src/index.js";

test("accepts the supported protocol version", () => {
    expect(protocolVersionSchema.parse(PROTOCOL_VERSION)).toBe(1);
});

test.each([2, "1", null])("rejects unsupported wire version %j", (version) => {
    expect(protocolVersionSchema.safeParse(version).success).toBe(false);
});
