const buttonBase =
    "web:inline-flex web:items-center web:justify-center web:gap-[7px] web:border web:border-solid web:leading-[1.2] web:[font-family:inherit] web:text-[14px] web:font-semibold web:cursor-pointer web:disabled:opacity-55 web:disabled:cursor-default web:[&_svg]:size-4";
const neutral = "web:border-[#adbbb7] web:bg-white web:text-ink web:hover:bg-soft";
const buttonSize = "web:min-h-9 web:px-[13px] web:py-[7px]";
export const button = `${buttonBase} ${buttonSize} ${neutral}`;
export const iconButton = `${buttonBase} ${neutral} web:size-8 web:p-[6px]`;
export const primaryButton = `${buttonBase} ${buttonSize} web:bg-accent web:border-accent web:text-white web:hover:bg-[#124e42]`;
export const dangerButton = `${buttonBase} ${buttonSize} web:bg-[#932f28] web:border-[#932f28] web:text-white web:hover:bg-[#79251f]`;
export const dialogActions = "web:flex web:gap-2 web:flex-wrap web:justify-end web:mt-[22px]";
export const label = "web:grid web:gap-[5px] web:font-semibold web:text-[14px] web:min-w-0";
export const input =
    "web:box-border web:w-full web:min-h-[38px] web:py-2 web:px-[10px] web:border web:border-solid web:border-[#a4b5b0] web:[font:inherit] web:font-normal web:text-ink web:placeholder:text-[#617069]";
