import { randomUUID } from "node:crypto";
import { closeSync, openSync, readSync, unlinkSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_PAGE_BYTES, type Cell } from "@uidex-kit/protocol";

// Rows are newline-delimited JSON. Small results stay in memory. Larger results
// spill in batches to a private temporary file owned by this result handle.
export class StoredRows {
    private chunks: Buffer[] = [];
    private pending = 0;
    private size = 0;
    private offset = 0;
    private window: Buffer = Buffer.alloc(0);
    private windowOffset = 0;
    private file: { fd: number; path: string } | undefined;

    append(row: Cell[]) {
        const line = Buffer.from(JSON.stringify(row) + "\n");
        if (line.length > MAX_PAGE_BYTES) throw new Error("A row exceeds the page size limit");
        this.chunks.push(line);
        this.size += line.length;
        this.pending += line.length;
        if (this.pending >= (this.file ? 65536 : MAX_PAGE_BYTES)) this.flush();
    }

    private flush() {
        if (!this.file) {
            const path = join(tmpdir(), "uidex-" + randomUUID());
            this.file = { fd: openSync(path, "wx+", 0o600), path };
            // POSIX keeps the descriptor usable and reclaims the file on process exit.
            if (process.platform !== "win32") unlinkSync(path);
        }
        const bytes = Buffer.concat(this.chunks, this.pending);
        let written = 0;
        while (written < bytes.length) written += writeSync(this.file.fd, bytes, written, bytes.length - written);
        this.chunks = [];
        this.pending = 0;
    }

    finish() {
        if (this.file) this.flush();
        else this.window = Buffer.concat(this.chunks, this.pending);
        this.chunks = [];
        this.pending = 0;
    }

    private readWindow(fd: number) {
        this.windowOffset = this.offset;
        this.window = Buffer.allocUnsafe(Math.min(MAX_PAGE_BYTES, this.size - this.offset));
        let read = 0;
        while (read < this.window.length) {
            const count = readSync(fd, this.window, read, this.window.length - read, this.offset + read);
            if (!count) throw new Error("Incomplete stored result");
            read += count;
        }
    }

    page(limit: number, budget: number) {
        const rows: Cell[][] = [];
        while (this.offset < this.size && rows.length < limit) {
            let start = this.offset - this.windowOffset;
            let end = this.window.indexOf(10, start);
            if (end < 0 && this.file) {
                this.readWindow(this.file.fd);
                start = 0;
                end = this.window.indexOf(10);
            }
            if (end < 0) throw new Error("Incomplete stored row");
            const size = end + 1 - start;
            if (size > budget) break;
            rows.push(JSON.parse(this.window.toString("utf8", start, end)) as Cell[]);
            this.offset += size;
            budget -= size;
        }
        return { rows, done: this.offset === this.size };
    }

    close() {
        if (this.file) {
            try {
                closeSync(this.file.fd);
            } finally {
                if (process.platform === "win32") unlinkSync(this.file.path);
            }
            this.file = undefined;
        }
        this.chunks = [];
        this.window = Buffer.alloc(0);
    }
}
