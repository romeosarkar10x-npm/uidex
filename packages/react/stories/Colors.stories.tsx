import { useLayoutEffect, useRef, useState } from "react";
import type { Meta } from "@storybook/react-vite";
import { useExplorerSettings, useExplorerTheme } from "../src/index.js";
import { Example, rule } from "./Example.js";

export default { title: "Foundations/Colors" } satisfies Meta;

const groups = {
    "Surfaces and text": ["surface", "soft", "line", "ink", "muted", "editor"],
    Interaction: ["accent", "on-accent", "accent-hover", "focus", "hover", "selection", "statement"],
    Feedback: ["warning", "warning-bg", "error", "error-bg"],
};
const syntax = { "SQL syntax": ["keyword", "string", "type", "number", "operator", "comment"] };

function Palette({ scheme, sql = false }: { scheme?: "light" | "dark"; sql?: boolean }) {
    const { settings } = useExplorerSettings();
    const active = useExplorerTheme(settings.theme);
    const theme = scheme ?? active;
    const root = useRef<HTMLDivElement>(null);
    const [colors, setColors] = useState<Record<string, string>>({});
    const [notice, setNotice] = useState("");
    const sections = sql ? syntax : groups;
    useLayoutEffect(() => {
        setNotice("");
        if (!root.current) return;
        const style = getComputedStyle(root.current);
        setColors(
            Object.fromEntries(
                Object.values(sections)
                    .flat()
                    .map((name) => [name, style.getPropertyValue("--uidex-paint-" + name).trim()]),
            ),
        );
    }, [sections, theme]);
    async function copy(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            setNotice("Copied " + text);
        } catch {
            setNotice("Clipboard unavailable. Select the text to copy it manually.");
        }
    }
    return (
        <div ref={root} data-component="Palette" data-uidex-theme={theme}>
            <Example
                kind="Foundation"
                name={sql ? "SQL syntax" : theme === "light" ? "Light palette" : "Dark palette"}
                description="Click a swatch or its value to copy the color. Click the CSS variable to copy its name."
            >
                <div
                    role="status"
                    className="demo:sticky demo:top-0 demo:z-10 demo:bg-paper demo:text-brand demo:text-xs demo:font-code demo:wrap-anywhere demo:py-2 demo:empty:hidden"
                >
                    {notice}
                </div>
                {sql && (
                    <pre
                        className={
                            rule +
                            " demo:m-0 demo:overflow-auto demo:p-4 demo:font-code demo:bg-[var(--uidex-paint-editor)]"
                        }
                    >
                        <span className="demo:text-[var(--uidex-paint-comment)]">-- Recent sales</span>
                        {"\n"}
                        <span className="demo:text-[var(--uidex-paint-keyword)]">SELECT</span>{" "}
                        <span className="demo:text-[var(--uidex-paint-string)]">'East'</span>
                        {"::"}
                        <span className="demo:text-[var(--uidex-paint-type)]">text</span>
                        {", "}
                        <span className="demo:text-[var(--uidex-paint-number)]">12</span>{" "}
                        <span className="demo:text-[var(--uidex-paint-operator)]">+</span>{" "}
                        <span className="demo:text-[var(--uidex-paint-number)]">3</span>;
                    </pre>
                )}
                {Object.entries(sections).map(([title, names]) => (
                    <section key={title}>
                        <h2 className="demo:text-lg demo:mt-5 demo:mb-3">{title}</h2>
                        <div className="demo:grid demo:grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))] demo:gap-3">
                            {names.map((name) => {
                                const token = "--uidex-color-" + name;
                                const value = colors[name] ?? "";
                                const action =
                                    "demo:block demo:w-full demo:cursor-pointer demo:text-left demo:bg-transparent demo:border-0 demo:text-ink demo:p-0 demo:hover:underline";
                                return (
                                    <div key={name} className={rule + " demo:min-w-0"}>
                                        <button
                                            type="button"
                                            aria-label={"Copy " + name + " color"}
                                            className={action}
                                            onClick={() => void copy(value)}
                                        >
                                            <span
                                                className="demo:block demo:h-[68px] demo:[border-bottom:1px_solid_var(--uidex-paint-line)]"
                                                style={{ backgroundColor: value }}
                                            />
                                            <span className="demo:flex demo:items-center demo:justify-between demo:gap-1 demo:px-3 demo:pt-3 demo:[font-family:var(--ux-font-sans)] demo:text-sm">
                                                <strong className="demo:capitalize">{name.replaceAll("-", " ")}</strong>
                                                <span className="demo:text-xs demo:font-code">{value}</span>
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className={
                                                action +
                                                " demo:font-code demo:text-[11px] demo:text-subtle demo:px-3! demo:pt-1! demo:pb-3! demo:wrap-anywhere"
                                            }
                                            onClick={() => void copy(token)}
                                        >
                                            {token}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                ))}
            </Example>
        </div>
    );
}
export const ActiveTheme = { render: () => <Palette /> };
export const LightPalette = { render: () => <Palette scheme="light" /> };
export const DarkPalette = { render: () => <Palette scheme="dark" /> };
export const SqlSyntax = { name: "SQL syntax", render: () => <Palette sql /> };
