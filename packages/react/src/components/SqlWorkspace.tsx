import type { ReactNode } from "react";
import { panelHeader } from "./styles.js";

interface SqlWorkspaceProps {
    sidebarDocked: boolean;
    sidebarFloating: boolean;
    children: ReactNode;
}

export function SqlWorkspace({ sidebarDocked, sidebarFloating, children }: SqlWorkspaceProps) {
    return (
        <div
            data-component="SqlWorkspace"
            className="uidex:flex uidex:min-w-0 uidex:flex-col uidex:flex-1"
            ref={(node) => {
                if (node) node.inert = sidebarFloating;
            }}
        >
            <header className={sidebarDocked ? panelHeader : `${panelHeader} uidex:pl-[52px]`}>
                <h2 className="uidex:m-0 uidex:text-[1.15rem] uidex:font-[650] uidex:tracking-[-0.02em]">SQL</h2>
            </header>
            <section
                className="uidex:p-[16px] uidex:@max-[481px]:p-[8px] uidex:overflow-auto uidex:flex-1 uidex:min-h-0 uidex:[container-type:size]"
                aria-label="SQL"
            >
                {children}
            </section>
        </div>
    );
}
