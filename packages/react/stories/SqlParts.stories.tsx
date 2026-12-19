import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent } from "storybook/test";
import { SqlEditor, type Explorer } from "../src/index.js";
import { SidebarLayout } from "../src/components/SidebarLayout.js";
import { DataTab as Data } from "../src/components/DataTab.js";
import { Example, rule } from "./Example.js";
import { Session } from "./Session.js";
import { queries } from "./fixture.js";

export default { title: "SQL Editor/Components" } satisfies Meta;
function prepareTabs(e: Explorer) {
    e.renameTab(1, "Customers");
    e.renameTab(e.addTab(queries.totals), "Order totals");
    const closed = e.addTab(queries.wide);
    e.renameTab(closed, "Shipments");
    e.closeTab(closed);
    e.selectTab(1);
}
function TabsDemo({ name, description }: { name: string; description: string }) {
    return (
        <Example name={name} description={description}>
            <div
                data-component="TabsDemo"
                className={rule + " demo:h-[max(400px,60dvh)] demo:flex demo:flex-col demo:overflow-hidden"}
            >
                <Session setup={prepareTabs}>
                    {(explorer) => (
                        <SidebarLayout explorer={explorer} initialSidebar={{ width: 260, open: false }}>
                            {undefined}
                        </SidebarLayout>
                    )}
                </Session>
            </div>
        </Example>
    );
}
export const SqlTabBar = {
    name: "SqlTabBar",
    render: () => (
        <TabsDemo
            name="SqlTabBar"
            description="Switch between drafts, add a new tab, or right-click a tab to rename it."
        />
    ),
};
export const ClosedTabsMenu: StoryObj = {
    name: "ClosedTabsMenu",
    render: () => (
        <TabsDemo
            name="ClosedTabsMenu"
            description="Reopen the Shipments draft. Close any SQL tab to put it back in the history menu."
        />
    ),
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("button", { name: "Recently closed SQL tabs" }));
    },
};
export const SqlWorkspace = {
    name: "SqlWorkspace",
    render: () => (
        <TabsDemo
            name="SqlWorkspace"
            description="Run either draft with Shift+Enter. Each tab keeps its own editor and results."
        />
    ),
};
export const DataTab = {
    name: "DataTab",
    render: () => (
        <Example name="DataTab" description="A table preview loads rows for sales.customers when it opens.">
            <Session
                setup={(e) => {
                    e.browseData({ schema: "sales", table: "customers" });
                }}
            >
                {(explorer) => <Data explorer={explorer} />}
            </Session>
        </Example>
    ),
};

function EditorDemo({ name, description }: { name: string; description: string }) {
    return (
        <Example name={name} kind={name === "SqlEditor" ? "Public" : "Internal"} description={description}>
            <div data-component="EditorDemo" className={rule + " demo:h-[max(320px,50dvh)] demo:flex demo:flex-col"}>
                <Session>{(explorer) => <SqlEditor explorer={explorer} fillHeight />}</Session>
            </div>
        </Example>
    );
}
export const Editor = {
    name: "SqlEditor",
    render: () => (
        <EditorDemo
            name="SqlEditor"
            description="Edit a sample query. Press Ctrl+Space for suggestions or right-click for formatting and Vim mode."
        />
    ),
};
export const StatusLine = {
    render: () => (
        <EditorDemo
            name="Status line"
            description="Select text to see the character count. Change indentation or enable Vim from the context menu."
        />
    ),
};
export const SqlEditorMenu: StoryObj = {
    name: "SqlEditorMenu",
    render: () => (
        <EditorDemo
            name="SqlEditorMenu"
            description="Use the context menu to copy, format, or run the current statement."
        />
    ),
    play: async ({ canvas }) => {
        const editor = await canvas.findByRole("textbox");
        editor.focus();
        await userEvent.keyboard("{Shift>}{F10}{/Shift}");
    },
};

export const EditorSplit: StoryObj = {
    name: "EditorSplit",
    render: () => (
        <TabsDemo
            name="EditorSplit"
            description="Drag the horizontal grip to share space between the query and its results. Double-click to restore the initial split."
        />
    ),
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("button", { name: "Run statement" }));
    },
};

export const ProfileEditor: StoryObj = {
    name: "ProfileEditor",
    render: () => (
        <TabsDemo
            name="ProfileEditor"
            description="Change the selected draft and switch tabs. Each draft keeps its own cursor, selection, and undo history."
        />
    ),
    play: async ({ canvas }) => {
        await userEvent.click(await canvas.findByRole("tab", { name: "Order totals" }));
    },
};
