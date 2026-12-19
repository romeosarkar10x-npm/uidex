import type { Preview } from "@storybook/react-vite";
import { withTheme } from "../stories/StoryTheme.js";
import "../src/style.css";
import "../stories/showcase.css";

document.documentElement.classList.add("uidex:scrollbars");

export default {
    globalTypes: {
        theme: {
            description: "Preview theme",
            toolbar: {
                title: "System",
                icon: "paintbrush",
                dynamicTitle: true,
                items: [
                    { value: "system", title: "System", icon: "browser" },
                    { value: "light", title: "Light", icon: "sun" },
                    { value: "dark", title: "Dark", icon: "moon" },
                ],
            },
        },
    },
    decorators: [withTheme],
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
        options: {
            storySort: {
                order: [
                    "Foundations",
                    ["Colors", "Reference"],
                    "Components",
                    ["Inputs", "Buttons", "Menus", "Feedback", "Layout"],
                    "Database",
                    ["Components", "Schema sidebar"],
                    "SQL Editor",
                    "Results",
                    ["Standalone grid", "Grid components", "Statements", "Query states"],
                    "Settings",
                    "Workspaces",
                ],
            },
        },
    },
} satisfies Preview;
