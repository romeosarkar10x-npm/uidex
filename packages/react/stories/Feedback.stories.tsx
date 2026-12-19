import type { Meta } from "@storybook/react-vite";
import { useStore } from "zustand";
import { StatusNote as Note } from "../src/components/StatusNote.js";
import { QueryTimer as Timer } from "../src/components/QueryTimer.js";
import { button } from "../src/components/styles.js";
import type { Explorer } from "../src/index.js";
import { Example, row } from "./Example.js";
import { Session } from "./Session.js";
import { queries } from "./fixture.js";

export default { title: "Components/Feedback" } satisfies Meta;
export const StatusNote = {
    name: "StatusNote",
    render: () => (
        <Example name="StatusNote" description="A non-blocking message for a change in connection or query state.">
            <Note>Remaining results closed. You can still inspect the rows already loaded.</Note>
        </Example>
    ),
};
function TimerDemo({ explorer }: { explorer: Explorer }) {
    const running = useStore(explorer.store, (s) => s.runningTab !== null);
    return (
        <div data-component="TimerDemo" className={row}>
            <button
                type="button"
                className={button}
                onClick={() => void (running ? explorer.stop() : explorer.run(queries.loading))}
            >
                {running ? "Stop" : "Start timer"}
            </button>
            <button
                type="button"
                className={button}
                disabled={running}
                onClick={() => void explorer.run(queries.customers)}
            >
                Run sample
            </button>
            <Timer explorer={explorer} />
        </div>
    );
}
export const QueryTimer = {
    name: "QueryTimer",
    render: () => (
        <Example name="QueryTimer" description="Stop a pending query or run the sample to see its total duration.">
            <Session setup={(e) => void e.run(queries.loading)}>
                {(explorer) => <TimerDemo explorer={explorer} />}
            </Session>
        </Example>
    ),
};
