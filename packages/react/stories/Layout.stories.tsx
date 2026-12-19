import type { Meta } from "@storybook/react-vite";
import { SidebarLayout as Layout } from "../src/components/SidebarLayout.js";
import { ResultGrid } from "../src/index.js";
import { Example, rule } from "./Example.js";
import { Session } from "./Session.js";
import { customers } from "./fixture.js";

export default { title: "Components/Layout" } satisfies Meta;
function SplitDemo({ name, description }: { name: string; description: string }) {
    return (
        <Example name={name} description={description}>
            <div
                data-component="SplitDemo"
                className={rule + " demo:flex demo:flex-col demo:h-[max(440px,65dvh)] demo:overflow-hidden"}
            >
                <Session>{(explorer) => <Layout explorer={explorer}>{undefined}</Layout>}</Session>
            </div>
        </Example>
    );
}
export const PanelResizeHandle = {
    name: "PanelResizeHandle",
    render: () => (
        <SplitDemo
            name="PanelResizeHandle"
            description="Drag the horizontal editor divider or vertical sidebar divider. Double-click a divider to reset its position."
        />
    ),
};
export const SidebarLayout = {
    name: "SidebarLayout",
    render: () => (
        <SplitDemo
            name="SidebarLayout"
            description="Hide and reopen the sidebar. On narrow screens it floats over the workspace."
        />
    ),
};
export const ColumnResizeHandle = {
    name: "ColumnResizeHandle",
    render: () => (
        <Example
            name="ColumnResizeHandle"
            description="Drag a column boundary to change its width. Double-click to fit the longest value."
        >
            <ResultGrid data={customers} />
        </Example>
    ),
};
