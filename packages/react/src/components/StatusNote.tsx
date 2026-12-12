import type { ReactNode } from "react";

export function StatusNote({ children }: { children: ReactNode }) {
    return (
        <p data-component="StatusNote" role="status" className="ux-note">
            {children}
        </p>
    );
}
