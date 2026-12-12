import type { ReactNode } from "react";

export function StatusNote({ children }: { children: ReactNode }) {
    return (
        <p
            data-component="StatusNote"
            role="status"
            className="uidex:bg-[#fff7e7] uidex:[border-left:3px_solid_#966820] uidex:py-[8px] uidex:px-[12px] uidex:mx-0 uidex:my-[8px]"
        >
            {children}
        </p>
    );
}
