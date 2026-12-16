import type { QueryPage } from "@uidex-kit/protocol";

// Blobs retain exportable pages without keeping every decoded cell in the JS heap.
export class ResultPages {
    private readonly pages: Blob[] = [];
    private pending: Promise<QueryPage> | undefined;
    complete = false;

    constructor(
        first: QueryPage,
        private readonly fetchNext: () => Promise<QueryPage>,
    ) {
        this.append(first);
    }

    private append(page: QueryPage) {
        this.pages.push(new Blob([JSON.stringify(page)]));
        this.complete = page.done;
        return page;
    }

    async read(index: number): Promise<QueryPage> {
        const cached = this.pages[index];
        if (cached) return JSON.parse(await cached.text()) as QueryPage;
        if (index !== this.pages.length || this.complete) throw new Error("Result page is unavailable.");
        // The backend advances on fetch. Reuse a rejected request too, since
        // retrying after a lost response could silently skip a page.
        this.pending ??= this.fetchNext().then((page) => {
            const appended = this.append(page);
            this.pending = undefined;
            return appended;
        });
        return this.pending;
    }

    async *rows(signal: AbortSignal) {
        for (let i = 0; ; i++) {
            signal.throwIfAborted();
            const page = await this.read(i);
            signal.throwIfAborted();
            yield page.rows;
            if (page.done) return;
        }
    }
}
