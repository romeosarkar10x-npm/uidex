import { defineConfig } from "vite";

export default defineConfig({
    build: {
        emptyOutDir: false,
        lib: { entry: "preload.ts", formats: ["cjs"], fileName: () => "preload.cjs" },
        rolldownOptions: { external: ["electron"] },
    },
});
