import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";

if (process.env.STORYBOOK_UIDEX_PAGES === "true") {
    addons.setConfig({
        theme: create({ base: "light", brandTitle: "← UIDEX Docs", brandUrl: "../", brandTarget: "_self" }),
    });
}
