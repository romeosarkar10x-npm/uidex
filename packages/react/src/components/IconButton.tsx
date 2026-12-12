import type { ButtonHTMLAttributes } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    label: string;
}

export function IconButton({ label, title = label, ...props }: IconButtonProps) {
    return <button type="button" {...props} data-component="IconButton" aria-label={label} title={title} />;
}
