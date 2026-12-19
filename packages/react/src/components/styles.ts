export const surface =
    "uidex:scrollbars uidex:box-border uidex:rounded-none uidex:bg-surface uidex:text-ink uidex:font-interface uidex:text-[length:var(--uidex-font-size,14px)] uidex:leading-[1.5] uidex:[&_*]:box-border uidex:[&_*]:rounded-none! uidex:[&_:focus-visible]:outline-2 uidex:[&_:focus-visible]:outline-solid uidex:[&_:focus-visible]:outline-focus uidex:[&_:focus-visible]:-outline-offset-2";
export const field =
    "uidex:min-h-[34px] uidex:rounded-none uidex:[font:inherit] uidex:text-inherit uidex:disabled:opacity-60 uidex:disabled:cursor-default uidex:border uidex:border-solid uidex:border-line uidex:bg-surface";
export const buttonBase =
    "uidex:min-h-[34px] uidex:rounded-none uidex:[font:inherit] uidex:text-inherit uidex:disabled:opacity-60 uidex:disabled:cursor-default uidex:inline-flex uidex:items-center uidex:justify-center uidex:gap-[6px] uidex:cursor-pointer uidex:px-[10px] uidex:py-[4px]";
export const button = `${buttonBase} uidex:border uidex:border-solid uidex:border-line uidex:bg-surface uidex:enabled:hover:bg-soft`;
export const tableAction = `${buttonBase} uidex:min-w-0 uidex:border-0 uidex:bg-transparent uidex:enabled:hover:bg-soft`;
export const panelHeader =
    "uidex:h-[var(--uidex-header-height,40px)] uidex:pointer-coarse:h-[45px] uidex:flex uidex:flex-none uidex:items-center uidex:bg-soft uidex:[border-bottom:1px_solid_var(--uidex-paint-line)]";
