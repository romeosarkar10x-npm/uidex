import { ChevronLeftIcon, ChevronRightIcon } from "../icons.js";
import { IconButton } from "./IconButton.js";

interface ResultPaginationProps {
    current: number;
    canGoBack: boolean;
    canGoForward: boolean;
    onPrevious: () => void;
    onNext: () => void;
}

export function ResultPagination({ current, canGoBack, canGoForward, onPrevious, onNext }: ResultPaginationProps) {
    return (
        <nav
            data-component="ResultPagination"
            aria-label="Result pages"
            className="uidex:flex uidex:items-center uidex:gap-1"
        >
            <IconButton label="Previous page" className="uidex:w-[34px]" disabled={!canGoBack} onClick={onPrevious}>
                <ChevronLeftIcon />
            </IconButton>
            <span aria-live="polite" className="uidex:whitespace-nowrap uidex:text-xs uidex:tabular-nums uidex:px-1">
                Page {current}
            </span>
            <IconButton label="Next page" className="uidex:w-[34px]" disabled={!canGoForward} onClick={onNext}>
                <ChevronRightIcon />
            </IconButton>
        </nav>
    );
}
