import type { ReactNode } from "react";
import { Tooltip } from "../src/index.js";
import { surface } from "../src/components/styles.js";
import { explorerStyle, useExplorerSettings } from "../src/settings.js";

export function Example({
    name,
    kind = "Internal",
    description,
    children,
}: {
    name: string;
    kind?: "Public" | "Internal" | "Style" | "Foundation";
    description: string;
    children: ReactNode;
}) {
    const { settings } = useExplorerSettings();
    return (
        <main
            data-component="Example"
            style={explorerStyle(settings)}
            className={surface + " demo:min-h-dvh demo:p-[clamp(16px,4vw,52px)]"}
        >
            <div className="demo:max-w-[1040px] demo:mx-auto">
                <header className="demo:mb-6">
                    <div className="demo:flex demo:items-center demo:gap-2 demo:font-code demo:text-xs demo:text-brand">
                        <span className="demo:size-2 demo:bg-brand" />
                        {kind === "Public"
                            ? "Public · @uidex-kit/react"
                            : kind === "Style"
                              ? "Shared style"
                              : kind === "Internal"
                                ? "Internal component"
                                : "Foundations"}
                    </div>
                    <h1 className="demo:mt-2 demo:mb-1 demo:text-[clamp(24px,4vw,36px)] demo:leading-tight demo:tracking-tight demo:wrap-anywhere">
                        {name}
                    </h1>
                    <p className="demo:m-0 demo:text-subtle demo:max-w-[70ch]">{description}</p>
                </header>
                <section
                    className={
                        kind === "Foundation"
                            ? ""
                            : "demo:border demo:border-solid demo:border-rule demo:p-[clamp(12px,2vw,24px)] demo:min-w-0"
                    }
                >
                    {children}
                    <Tooltip />
                </section>
            </div>
        </main>
    );
}

export const row = "demo:flex demo:flex-wrap demo:gap-3 demo:items-center";
export const stack = "demo:grid demo:gap-4 demo:min-w-0";
export const rule = "demo:border demo:border-solid demo:border-rule";
