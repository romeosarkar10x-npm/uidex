import { defineConfig } from "@playwright/test";

export default defineConfig({ testDir: "./test", testMatch: "*.smoke.ts", workers: 1 });
