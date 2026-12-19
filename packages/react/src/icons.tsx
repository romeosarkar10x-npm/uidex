import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Keyboard,
    History,
    Settings,
    Database,
    X,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Check,
    RefreshCw,
    PanelLeftClose,
    PanelLeftOpen,
    Play,
    Plus,
    AlignLeft,
    Square,
} from "lucide-react";
import { LuKeyRound } from "react-icons/lu";
import type { IconBaseProps } from "react-icons";
import type { ComponentType } from "react";

function icon(name: string, Glyph: ComponentType<IconBaseProps>) {
    function Icon(props: IconBaseProps) {
        return (
            <Glyph
                aria-hidden={props["aria-label"] ? undefined : true}
                {...props}
                className={["uidex:size-[16px] uidex:flex-none", props.className].filter(Boolean).join(" ")}
                data-component={name}
            />
        );
    }
    Icon.displayName = name;
    return Icon;
}
export const SettingsIcon = icon("SettingsIcon", Settings);
export const DatabaseIcon = icon("DatabaseIcon", Database);
export const CloseIcon = icon("CloseIcon", X);
export const ChevronLeftIcon = icon("ChevronLeftIcon", ChevronLeft);
export const ChevronRightIcon = icon("ChevronRightIcon", ChevronRight);
export const ChevronDownIcon = icon("ChevronDownIcon", ChevronDown);
export const CheckIcon = icon("CheckIcon", Check);
export const RefreshIcon = icon("RefreshIcon", RefreshCw);
export const PanelLeftCloseIcon = icon("PanelLeftCloseIcon", PanelLeftClose);
export const PanelLeftOpenIcon = icon("PanelLeftOpenIcon", PanelLeftOpen);
export const PlayIcon = icon("PlayIcon", Play);
export const FormatIcon = icon("FormatIcon", AlignLeft);
export const StopIcon = icon("StopIcon", Square);
export const PrimaryKeyIcon = icon("PrimaryKeyIcon", LuKeyRound);
export const ArrowDownIcon = icon("ArrowDownIcon", ArrowDown);
export const ArrowUpIcon = icon("ArrowUpIcon", ArrowUp);
export const ArrowUpDownIcon = icon("ArrowUpDownIcon", ArrowUpDown);
export const KeyboardIcon = icon("KeyboardIcon", Keyboard);
export const PlusIcon = icon("PlusIcon", Plus);
export const HistoryIcon = icon("HistoryIcon", History);
