import type { Preview } from "@storybook/react-vite";
import "@uidex-kit/react/style.css";
import "../stories/showcase.css";

document.documentElement.classList.add("uidex:scrollbars");

export default {
    loaders: [
        async () => {
            await Promise.all([
                document.fonts.load('14px "Space Grotesk"'),
                document.fonts.load('14px "Space Mono"'),
                document.fonts.load('bold 14px "Space Mono"'),
            ]);
            return {};
        },
    ],
    parameters: {
        layout: "fullscreen",
        options: { storySort: { order: ["Explorer", "Modal", "SQL editor", "Schema sidebar", "Results"] } },
    },
} satisfies Preview;
