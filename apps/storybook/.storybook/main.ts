import type { StorybookConfig } from "@storybook/react-vite";

import tailwind from "@tailwindcss/vite";

export default {
    framework: "@storybook/react-vite",
    viteFinal(config) {
        return { ...config, base: "./", plugins: [...(config.plugins ?? []), tailwind()] };
    },
    stories: ["../stories/*.stories.tsx"],
    core: { disableTelemetry: true },
    typescript: { reactDocgen: false },
} satisfies StorybookConfig;
