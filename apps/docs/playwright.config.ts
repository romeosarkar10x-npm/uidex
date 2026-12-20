import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./test",
    testMatch: "*.journey.ts",
    use: { baseURL: "http://127.0.0.1:5199/uidex/" },
    webServer: {
        command: "vite preview --host 127.0.0.1 --port 5199 --strictPort --base /uidex/",
        url: "http://127.0.0.1:5199/uidex/",
    },
});
