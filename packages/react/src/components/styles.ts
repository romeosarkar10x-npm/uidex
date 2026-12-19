export const surface =
    "uidex:scrollbars uidex:box-border uidex:rounded-none uidex:bg-surface uidex:text-ink uidex:font-interface uidex:text-[length:var(--uidex-font-size,14px)] uidex:leading-[1.5] uidex:[&_*]:box-border uidex:[&_*]:rounded-none! uidex:focus:outline-none! uidex:[&_:focus]:outline-none!";
export const field =
    "uidex:min-h-[34px] uidex:rounded-none uidex:[font:inherit] uidex:text-inherit uidex:disabled:opacity-60 uidex:disabled:cursor-default uidex:border uidex:border-solid uidex:border-line uidex:bg-surface";
export const buttonBase =
    "uidex:min-h-[34px] uidex:rounded-none uidex:[font:inherit] uidex:text-inherit uidex:disabled:opacity-60 uidex:disabled:cursor-default uidex:inline-flex uidex:items-center uidex:justify-center uidex:gap-[6px] uidex:cursor-pointer uidex:px-[10px] uidex:py-[4px]";
export const button = `${buttonBase} uidex:border uidex:border-solid uidex:border-line uidex:bg-surface uidex:enabled:hover:bg-soft`;
export const tableAction = `${buttonBase} uidex:min-w-0 uidex:border-0 uidex:bg-transparent uidex:enabled:hover:bg-soft`;
export const panelHeader =
    "uidex:h-[var(--uidex-header-height,40px)] uidex:pointer-coarse:h-[45px] uidex:flex uidex:flex-none uidex:items-center uidex:bg-soft uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]";
export const checkbox =
    "uidex:appearance-none uidex:rounded-none uidex:box-border uidex:size-[17px] uidex:grid uidex:place-content-center uidex:shrink-0 uidex:m-0 uidex:cursor-pointer uidex:border uidex:border-solid uidex:border-muted uidex:bg-surface uidex:checked:bg-accent uidex:checked:border-accent uidex:checked:after:content-[''] uidex:checked:after:w-[4px] uidex:checked:after:h-[8px] uidex:checked:after:-translate-y-px uidex:checked:after:rotate-45 uidex:checked:after:border-solid uidex:checked:after:border-on-accent uidex:checked:after:[border-width:0_2px_2px_0] uidex:forced-colors:appearance-auto";
export const primaryButton = `${buttonBase} uidex:bg-accent uidex:text-on-accent uidex:border uidex:border-solid uidex:border-accent uidex:enabled:hover:bg-accent-hover`;
