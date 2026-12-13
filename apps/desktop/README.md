# Desktop explorer

Set `UIDEX_READER_URL` to a PostgreSQL connection URL for a dedicated read-only role. To enable the read/write profile, also set `UIDEX_WRITER_URL` to a separate write-authorized role. Run `pnpm desktop` from the workspace root.

The window loads the built explorer from disk. Its sandboxed preload exposes the UIDEX message bridge. The main process owns the PostgreSQL connections and releases them when the window closes.

Run `pnpm test:desktop` with Docker and a display to exercise the window against a disposable PostgreSQL database. On headless Linux, run `xvfb-run -a pnpm test:desktop`.
