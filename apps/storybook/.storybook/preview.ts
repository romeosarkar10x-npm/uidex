import type { Preview } from "@storybook/react-vite";
import "@uidex-kit/react/style.css";
import "../stories/showcase.css";

export default {
    loaders: [
        async () => {
            await document.fonts.load('14px "Work Sans"');
            return {};
        },
    ],
    parameters: {
        layout: "fullscreen",
        options: { storySort: { order: ["Explorer", "Modal", "SQL editor", "Schema sidebar", "Results"] } },
    },
} satisfies Preview;
