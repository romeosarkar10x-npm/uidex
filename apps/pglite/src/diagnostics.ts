export function diagnostics(tab: string) {
    const start = performance.now();
    return (stage: string, details: Record<string, unknown> = {}, error?: unknown) => {
        const elapsedMs = Math.round(performance.now() - start);
        const prefix = `[Switchyard] ${tab} · ${stage}`;
        if (error === undefined) {
            console.info(prefix, JSON.stringify({ elapsedMs, ...details }));
        } else {
            // Avoid dumping PGlite error objects, which can include SQL and parameters.
            console.error(
                prefix,
                JSON.stringify({
                    elapsedMs,
                    ...details,
                    reason:
                        error instanceof Error
                            ? error.message
                            : typeof error === "string"
                              ? error
                              : "Unknown startup error",
                }),
            );
        }
    };
}
