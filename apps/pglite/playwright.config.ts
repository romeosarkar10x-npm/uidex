import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./test",
    testMatch: "*.journey.ts",
    workers: 1,
    use: { baseURL: "http://127.0.0.1:5199", trace: "retain-on-failure" },
    webServer: {
        command: "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5199 --strictPort",
        url: "http://127.0.0.1:5199",
    },
});
