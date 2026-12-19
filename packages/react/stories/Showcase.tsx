import { useEffect, useState } from "react";
import type { DatabaseClient } from "@uidex-kit/client";
import { DatabaseDialog, DatabaseExplorer } from "../src/index.js";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, waitFor, expect } from "storybook/test";
import { createFixture, queries } from "./fixture.js";

export function Showcase({
    sql = queries.customers,
    draftStorageKey,
    emptySchema = false,
    largeCatalog = false,
    refreshDelayMs = 0,
    dialog = false,
    unsupported = false,
}: {
    sql?: string;
    draftStorageKey?: string;
    emptySchema?: boolean;
    largeCatalog?: boolean;
    refreshDelayMs?: number;
    dialog?: boolean;
    unsupported?: boolean;
}) {
    const [client, setClient] = useState<DatabaseClient | null>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const fixture = createFixture(emptySchema, largeCatalog, refreshDelayMs);
        setClient(fixture);
        return () => {
            fixture.dispose();
        };
    }, [emptySchema, largeCatalog, refreshDelayMs]);
    return (
        <main
            data-component="Showcase"
            className={`${dialog ? "" : "demo:flex demo:h-dvh demo:flex-col demo:box-border"} demo:rounded-none demo:[&_*]:rounded-none! demo:p-[clamp(8px,2vw,24px)] demo:mx-auto`}
        >
            {client &&
                (dialog ? (
                    <>
                        <button
                            className="demo:[font:inherit] demo:text-inherit demo:py-[8px] demo:px-[16px] demo:bg-white demo:border demo:border-solid demo:border-[#8799a5] demo:rounded-none demo:focus-visible:outline-2 demo:focus-visible:outline-solid demo:focus-visible:outline-[#1266ad]"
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
                            {...(draftStorageKey ? { draftStorageKey } : {})}
                            support={
                                unsupported
                                    ? { ok: false, reason: "The host has disabled database access for this project." }
                                    : { ok: true }
                            }
                        />
                    </>
                ) : (
                    <DatabaseExplorer
                        fillHeight
                        client={client}
                        initialSql={sql}
                        {...(draftStorageKey ? { draftStorageKey } : {})}
                    />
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
            const connection = canvas.getByRole("combobox", { name: "Connection" });
            await userEvent.click(connection);
            await userEvent.click(canvas.getByRole("option", { name: "Warehouse · Read/write" }));
            await waitFor(async () => expect(connection).toHaveTextContent("Warehouse · Read/write"));
            await waitFor(async () => expect(button).toBeEnabled());
        }
        await userEvent.click(button);
    };
}
