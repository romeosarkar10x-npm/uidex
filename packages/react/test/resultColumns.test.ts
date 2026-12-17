import { expect, it, vi } from "vitest";
import { fitResultColumns, measureColumnValues } from "../src/components/useResultColumns.js";

it("keeps the dragged edge aligned when growing or shrinking any column", () => {
    const sizes = Array.from({ length: 3 }, () => ({ minimum: 60, preferred: 100 }));
    const before = fitResultColumns(sizes, new Map(), 600);
    expect(before).toEqual([200, 200, 200]);
    for (const index of [0, 1, 2]) {
        for (const width of [160, 240]) {
            const left = before.slice(0, index);
            const after = fitResultColumns(sizes, new Map([[index, width]]), 600, left);
            expect(after.slice(0, index + 1)).toEqual([...left, width]);
            if (index < 2) expect(after.reduce((a, b) => a + b)).toBe(600);
        }
    }
});

it("bounds sizing work across 2,000 rows and includes the last row", () => {
    const measure = vi.fn((text: string) => text.length);
    const rows = Array.from({ length: 2000 }, (_, i) => [i === 1999 ? "last row" : "a"]);
    expect(measureColumnValues(rows, 0, 25, measure)).toBe(8);
    expect(measure.mock.calls.length).toBeLessThanOrEqual(128);
});

it("stops measuring after a large JSON value without truncating the data", () => {
    const measure = vi.fn((text: string) => text.length);
    const json = JSON.stringify({ message: "event".repeat(10000) });
    const rows = [[json], [json]];
    expect(measureColumnValues(rows, 0, 3802, measure)).toBe(512);
    expect(measure).toHaveBeenCalledTimes(1);
    expect(rows[0]?.[0]).toBe(json);
});
