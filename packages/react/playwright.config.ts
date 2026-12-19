import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./test/visual",
    testMatch: "**/*.visual.ts",
    workers: 2,
    snapshotPathTemplate: "{testDir}/baselines/{projectName}/{arg}{ext}",
    expect: {
        toHaveScreenshot: {
            // Allow minor Chromium text rasterization differences between Linux environments.
            maxDiffPixels: 50,
            stylePath: "./test/visual/screenshot.css",
        },
    },
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: "http://127.0.0.1:6007",
        browserName: "chromium",
        locale: "en-US",
        timezoneId: "UTC",
        colorScheme: "light",
        reducedMotion: "reduce",
        deviceScaleFactor: 1,
        trace: "retain-on-failure",
    },
    projects: [
        { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
        { name: "narrow", use: { viewport: { width: 375, height: 740 } } },
    ],
    webServer: {
        command:
            "node node_modules/vite/bin/vite.js preview --outDir storybook-static --host 127.0.0.1 --port 6007 --strictPort",
        url: "http://127.0.0.1:6007/index.json",
    },
});
