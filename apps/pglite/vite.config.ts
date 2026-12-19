import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";

export default defineConfig({
    plugins: [tailwind()],
    worker: { format: "es" },
    optimizeDeps: { exclude: ["@electric-sql/pglite"] },
});
