import type { Meta } from "@storybook/react-vite";
import * as icons from "../src/icons.js";
import { choices, defaultExplorerSettings, explorerStyle } from "../src/settings.js";
import { Example, rule, stack } from "./Example.js";
export default { title: "Foundations/Reference" } satisfies Meta;

export const Typography = {
    render: () => (
        <Example
            kind="Foundation"
            name="Typography"
            description="Storybook uses Space Grotesk for the interface and Space Mono for SQL, identifiers, and values. Hosts can override both font families."
        >
            <div className={stack}>
                {["Interface", "Monospace"].map((family, i) => (
                    <section className={rule + " demo:p-5"} key={family}>
                        <h2 className="demo:m-0 demo:text-lg">
                            {family} · {i ? "Space Mono" : "Space Grotesk"}
                        </h2>
                        <code className="demo:text-subtle demo:font-code">
                            {i ? "--ux-font-mono" : "--ux-font-sans"}
                        </code>
                        {[12, 13, 14, 16, 20, 28].map((size) => (
                            <div className="demo:mt-4 demo:flex demo:gap-4 demo:items-baseline" key={size}>
                                <span className="demo:text-subtle demo:text-xs demo:font-code demo:shrink-0">
                                    {size} px
                                </span>
                                <span
                                    style={{ fontSize: size }}
                                    className={i ? "demo:font-code demo:wrap-anywhere" : ""}
                                >
                                    {i ? "SELECT id, total FROM orders LIMIT 25;" : "Warehouse · Monthly sales 2026"}
                                </span>
                            </div>
                        ))}
                    </section>
                ))}
            </div>
        </Example>
    ),
};

export const Icons = {
    render: () => (
        <Example
            name="Icons"
            kind="Foundation"
            description="Import these 16 px icons from @uidex-kit/react/icons. They inherit the surrounding text color."
        >
            <div className="demo:grid demo:grid-cols-[repeat(auto-fit,minmax(min(100%,155px),1fr))] demo:gap-2">
                {Object.entries(icons).map(([name, Icon]) => (
                    <div
                        key={name}
                        className={
                            rule +
                            " demo:flex demo:flex-col demo:items-center demo:gap-3 demo:py-5 demo:hover:text-brand demo:hover:bg-tint"
                        }
                    >
                        <Icon />
                        <code className="demo:font-code demo:text-[11px]">{name}</code>
                    </div>
                ))}
            </div>
        </Example>
    ),
};

export const SpacingAndDensity = {
    render: () => (
        <Example
            name="Spacing and density"
            kind="Foundation"
            description="Compare both interface densities and the three row heights available in settings."
        >
            <div className="demo:grid demo:grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] demo:gap-4">
                {choices.density.map((density) => (
                    <section
                        key={density}
                        style={explorerStyle({ ...defaultExplorerSettings, density })}
                        className={rule}
                    >
                        <strong className="demo:flex demo:items-center demo:justify-between demo:bg-wash demo:px-3 demo:capitalize demo:h-[var(--uidex-header-height)]">
                            {density} header{" "}
                            <span className="demo:font-code demo:text-xs demo:normal-case">
                                {density === "compact" ? "40 px" : "48 px"}
                            </span>
                        </strong>
                        {["customers", "orders", "shipments"].map((label) => (
                            <div
                                key={label}
                                className="demo:h-[var(--uidex-catalog-height)] demo:flex demo:items-center demo:px-3 demo:gap-1 demo:font-code demo:text-[13px]"
                            >
                                <icons.ChevronRightIcon />
                                {label}
                            </div>
                        ))}
                    </section>
                ))}
            </div>
            <h2 className="demo:text-lg demo:mt-7">Result rows</h2>
            <div className={stack}>
                {choices.rowHeight.map((height) => (
                    <div key={height} className={rule}>
                        {["Aster Studio", "Cedar Press", "Juniper Goods"].map((name, index) => (
                            <div
                                key={name}
                                style={{ height }}
                                className="demo:grid demo:grid-cols-[56px_1fr_64px] demo:items-center demo:font-code demo:text-[13px] demo:even:bg-wash demo:px-2"
                            >
                                <span>{101 + index}</span>
                                {name}
                                <span className="demo:text-subtle demo:text-right">{height} px</span>
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </Example>
    ),
};
