import type { Decorator } from "@storybook/react-vite";
import { useGlobals } from "storybook/preview-api";
import type { ReactNode } from "react";
import { SettingsContext, useExplorerSettings, useExplorerTheme, type ExplorerPreferences } from "../src/settings.js";

function StoryTheme({
    theme,
    change,
    children,
}: {
    theme: ExplorerPreferences["theme"] | undefined;
    change: (theme: ExplorerPreferences["theme"]) => void;
    children: ReactNode;
}) {
    const preferences = useExplorerSettings();
    const settings = { ...preferences.settings, theme: theme ?? preferences.settings.theme };
    const scheme = useExplorerTheme(settings.theme);
    return (
        <SettingsContext.Provider
            value={{
                settings,
                onSettingsChange(next) {
                    if (next.theme !== settings.theme) change(next.theme);
                    preferences.onSettingsChange({
                        ...next,
                        theme: next.theme !== settings.theme ? next.theme : preferences.settings.theme,
                    });
                },
            }}
        >
            <div data-component="StoryTheme" data-uidex-theme={scheme} className="demo:contents">
                {children}
            </div>
        </SettingsContext.Provider>
    );
}

export const withTheme: Decorator = (Story) => {
    const [globals, update] = useGlobals();
    const theme: unknown = globals.theme;
    return (
        <StoryTheme
            theme={theme === "light" || theme === "dark" || theme === "system" ? theme : undefined}
            change={(value) => {
                update({ theme: value });
            }}
        >
            <Story />
        </StoryTheme>
    );
};
