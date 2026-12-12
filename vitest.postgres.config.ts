import { defineConfig } from "vitest/config";

export default defineConfig({
    test: { include: ["packages/driver-postgres/test/**/*.integration.ts"] },
});
