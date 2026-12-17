import { button, tableAction } from "./styles.js";
import type { ButtonHTMLAttributes } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    label: string;
    variant?: "default" | "table";
}

export function IconButton({ label, title = label, className, variant = "default", ...props }: IconButtonProps) {
    return (
        <button
            className={[variant === "table" ? tableAction : button, className].filter(Boolean).join(" ")}
            type="button"
            {...props}
            data-component="IconButton"
            aria-label={label}
            data-uidex-tip={title}
        />
    );
}
