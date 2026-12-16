import { expect, test, vi } from "vitest";
import { ResultPages } from "../src/resultPages.js";
import { serializeResult, type ExportFormat } from "../src/components/resultExport.js";

const columns = [
    { name: "x", typeId: 25 },
    { name: "x", typeId: 3802 },
];
const pages = () => [[['a,"b"\n', '{"big":9007199254740993}']], [[null, '{"nested":true}']]];
const serialize = async (format: ExportFormat) =>
    (await serializeResult(format, columns, pages, new AbortController().signal)).text();

test("table downloads preserve columns, delimiters and database precision across pages", async () => {
    expect(await serialize("csv")).toBe('x,x\r\n"a,""b""\n","{""big"":9007199254740993}"\r\n,"{""nested"":true}"\r\n');
    expect(await serialize("tsv")).toContain('x\tx\n"a,""b""\n"\t');
    expect(await serialize("json")).toContain('"x_2":{"big":9007199254740993}');
    expect((await serialize("ndjson")).trimEnd().split("\n")).toHaveLength(2);
    expect(await serialize("markdown")).toContain('| a,"b"<br> |');
    expect(await serialize("sql")).toContain("VALUES (NULL, '{\"nested\":true}');");
    const ascii = await serializeResult(
        "ascii",
        [{ name: "字", typeId: 25 }],
        () => [[["a\nb"]]],
        new AbortController().signal,
    );
    expect(await ascii.text()).toBe("+----+\n| 字 |\n+----+\n| a  |\n| b  |\n+----+\n");
    expect(await (await serializeResult("json", columns, () => [[]], new AbortController().signal)).text()).toBe(
        "[]\n",
    );
});

test("paging and exporting share a fetch and never skip a failed page on retry", async () => {
    const first = { columns, rows: [["one", null]], done: false, affectedRows: null };
    const fetchNext = vi
        .fn()
        .mockResolvedValueOnce({ ...first, rows: [["two", null]] })
        .mockRejectedValue(new Error("Lost response"));
    const source = new ResultPages(first, fetchNext);
    const [page, concurrent] = await Promise.all([source.read(1), source.read(1)]);
    expect(concurrent).toEqual(page);
    expect(fetchNext).toHaveBeenCalledTimes(1);
    for (const format of ["csv", "json"] as const) {
        await expect(
            serializeResult(format, columns, source.rows.bind(source), new AbortController().signal),
        ).rejects.toThrow("Lost response");
    }
    expect(fetchNext).toHaveBeenCalledTimes(2);
});
