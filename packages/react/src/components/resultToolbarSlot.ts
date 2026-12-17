import { createContext } from "react";

// Standalone grids keep their own result controls when there is no editor toolbar.
export const ResultToolbarSlot = createContext<{
    element: HTMLDivElement | null;
    attach: (element: HTMLDivElement | null) => void;
} | null>(null);
