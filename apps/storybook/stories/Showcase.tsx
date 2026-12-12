import { useEffect, useState } from "react";
import type { DatabaseClient } from "@uidex-kit/client";
import { DatabaseDialog, DatabaseExplorer } from "@uidex-kit/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, waitFor, expect } from "storybook/test";
import { createFixture, queries } from "./fixture.js";

export function Showcase({
    sql = queries.customers,
    emptySchema = false,
    dialog = false,
    unsupported = false,
}: {
    sql?: string;
    emptySchema?: boolean;
    dialog?: boolean;
    unsupported?: boolean;
}) {
    const [client, setClient] = useState<DatabaseClient | null>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const fixture = createFixture(emptySchema);
        setClient(fixture);
        return () => {
            fixture.dispose();
        };
    }, [emptySchema]);
    return (
        <main data-component="Showcase" className="showcase">
            {client &&
                (dialog ? (
                    <>
                        <button
                            type="button"
                            onClick={() => {
                                setOpen(true);
                            }}
                        >
                            Open database
                        </button>
                        <DatabaseDialog
                            open={open}
                            onClose={() => {
                                setOpen(false);
                            }}
                            client={client}
                            initialSql={sql}
                            support={
                                unsupported
                                    ? { ok: false, reason: "The host has disabled database access for this project." }
                                    : { ok: true }
                            }
                        />
                    </>
                ) : (
                    <DatabaseExplorer client={client} initialSql={sql} />
                ))}
        </main>
    );
}
export type Story = StoryObj<Meta<typeof Showcase>>;
export function run(all = false, write = false): NonNullable<Story["play"]> {
    return async ({ canvas }) => {
        const button = await canvas.findByRole("button", { name: all ? "Run all" : "Run statement" });
        await waitFor(async () => expect(button).toBeEnabled());
        if (write) {
            const connection = canvas.getByRole("combobox");
            await userEvent.selectOptions(connection, canvas.getByRole("option", { name: "Warehouse · Read/write" }));
            await waitFor(async () => expect(connection).toHaveDisplayValue("Warehouse · Read/write"));
            await waitFor(async () => expect(button).toBeEnabled());
        }
        await userEvent.click(button);
    };
}
