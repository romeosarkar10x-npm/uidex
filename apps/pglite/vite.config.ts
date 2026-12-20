import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";

// libpg-query requests this exact relative URL as soon as the parser loads.
const fileName = "libpg-query.wasm";
const source = readFileSync(new URL(import.meta.resolve("libpg-query/wasm/libpg-query.wasm")));
export default defineConfig({
    plugins: [
        tailwind(),
        {
            name: "postgres-parser-wasm",
            configureServer(server) {
                server.middlewares.use("/src/" + fileName, (_request, response) => {
                    response.setHeader("Content-Type", "application/wasm");
                    response.end(source);
                });
            },
            generateBundle() {
                this.emitFile({ type: "asset", fileName: "assets/" + fileName, source });
            },
        },
    ],
    worker: { format: "es" },
    optimizeDeps: { exclude: ["@electric-sql/pglite"] },
});
