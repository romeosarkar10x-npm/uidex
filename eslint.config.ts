import eslint from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
    globalIgnores([
        ".agents/**",
        ".aws/**",
        ".codex/**",
        "**/dist/**",
        "**/storybook-static/**",
        "**/coverage/**",
        "**/test-results/**",
        "**/playwright-report/**",
    ]),
    eslint.configs.recommended,
    {
        files: ["**/*.{ts,tsx,mts,cts}"],
        extends: [tseslint.configs.strictTypeChecked],
        languageOptions: {
            parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
        },
    },
);
