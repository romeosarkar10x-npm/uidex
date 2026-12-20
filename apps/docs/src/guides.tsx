import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, BookOpen, Braces, Copy, Database, SlidersHorizontal, SquareTerminal } from "lucide-react";

export const repository = "https://github.com/romeosarkar10x-npm/uidex";
export const apps = [
    ["PGlite explorer", "pglite"],
    ["PostgreSQL workspace", "workspace"],
    ["Record shop", "record-shop"],
    ["Storybook", "storybook"],
] as const;

function CodeSample({ language, children }: { language: string; children: string }) {
    const [status, setStatus] = useState("Copy");
    return (
        <div data-component="CodeSample" className="docs:bg-ink docs:text-paper docs:mt-5 docs:mb-6">
            <div className="docs:flex docs:items-center docs:justify-between docs:border-b docs:border-paper/20 docs:pl-5 docs:font-mono docs:text-xs">
                <span className="docs:text-lime">{language}</span>
                <button
                    className="docs:flex docs:gap-2 docs:px-5 docs:items-center docs:h-11 docs:hover:text-lime"
                    onClick={() => {
                        if (!window.isSecureContext) {
                            setStatus("Select text to copy");
                            return;
                        }
                        void navigator.clipboard.writeText(children).then(
                            () => {
                                setStatus("Copied");
                            },
                            () => {
                                setStatus("Select text to copy");
                            },
                        );
                    }}
                    onBlur={() => {
                        setStatus("Copy");
                    }}
                >
                    <Copy size={15} aria-hidden="true" />
                    <span aria-live="polite">{status}</span>
                </button>
            </div>
            <pre tabIndex={0} className="docs:overflow-x-auto docs:p-5 docs:leading-7 docs:text-sm docs:sm:text-base">
                <code>{children}</code>
            </pre>
        </div>
    );
}

export const guides = [
    {
        path: "/",
        title: "Quickstart",
        icon: BookOpen,
        intro: "UIDEX is a database explorer for React. Run your first PostgreSQL query in the browser with eight books, four authors and no server setup.",
        body: (
            <>
                <h2>Open the sample database</h2>
                <p>
                    Launch PGlite in Chrome or Firefox. It opens in read-only mode with a starter query ready to run.
                    Keep this guide open alongside the editor.
                </p>
                <a
                    href="./pglite/"
                    target="_blank"
                    rel="noreferrer"
                    className="docs:inline-flex docs:items-center docs:gap-5 docs:bg-lime docs:border-2 docs:border-ink docs:shadow-[4px_4px_0_#102b25] docs:font-bold docs:py-3 docs:px-5 docs:mt-2 docs:hover:bg-orange"
                >
                    Open PGlite explorer <ArrowUpRight size={19} aria-hidden="true" />
                </a>
                <h2>Run your first query</h2>
                <p>
                    Choose <strong>Run statement</strong> to see the books in publication order. Then replace the editor
                    contents with this query and run it again to find the three oldest books.
                </p>
                <CodeSample language="SQL">{`SELECT b.title, a.name AS author, b.published
FROM sample.books AS b
JOIN sample.authors AS a ON a.id = b.author_id
ORDER BY b.published
LIMIT 3;`}</CodeSample>
                <div className="docs:overflow-x-auto">
                    <table className="docs:w-full docs:text-left docs:text-sm docs:[&_th]:bg-ink/5 docs:[&_th]:font-mono docs:[&_th]:font-normal docs:[&_tr>*]:p-3 docs:[&_tr>*]:border docs:[&_tr>*]:border-rule">
                        <caption className="docs:text-left docs:mb-2 docs:font-bold">
                            Expected result with the original sample data
                        </caption>
                        <thead>
                            <tr>
                                <th>title</th>
                                <th>author</th>
                                <th>published</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>Pride and Prejudice</td>
                                <td>Jane Austen</td>
                                <td>1813</td>
                            </tr>
                            <tr>
                                <td>Emma</td>
                                <td>Jane Austen</td>
                                <td>1815</td>
                            </tr>
                            <tr>
                                <td>Frankenstein</td>
                                <td>Mary Shelley</td>
                                <td>1818</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <h2>Try a change</h2>
                <p>
                    Put <code>WHERE b.published &gt; 1900</code> before <code>ORDER BY</code>. Both remaining books are
                    by Virginia Woolf. To try your own data, <Link to="/postgres">connect PostgreSQL</Link>.
                </p>
            </>
        ),
    },
    {
        path: "/explorer",
        title: "Using the explorer",
        icon: SquareTerminal,
        intro: "Browse tables, work with multiple statements and inspect the results without losing your SQL draft.",
        body: (
            <>
                <h2>Browse the catalog</h2>
                <p>
                    In the <a href="./pglite/">PGlite explorer</a>, expand the sample schema and open the context menu
                    for <code>books</code>. Choose the data view to preview rows in a separate tab. A schema filter
                    changes the sidebar only. Use qualified names such as <code>sample.books</code> in SQL.
                </p>
                <h2>Compare two results</h2>
                <CodeSample language="SQL">{`SELECT count(*) FROM sample.authors;
SELECT count(*) FROM sample.books;`}</CodeSample>
                <p>
                    Place the cursor in a statement and choose <strong>Run statement</strong> to execute it alone.
                    Choose <strong>Run all</strong> to inspect both outcomes. The original sample returns 4 and 8.
                    Available actions depend on the driver. PGlite cannot interrupt a running statement.
                </p>
                <h2>Edit sample data</h2>
                <p>
                    Choose <strong>PGlite · Read/write</strong> from the connection menu to enable writes. Changes
                    persist in browser storage and other tabs see them when you rerun a query. Clearing site data
                    removes the database. Keep a separate copy of anything important.
                </p>
                <h2>Run advanced SQL</h2>
                <p>
                    Choose <strong>PGlite · Full SQL</strong> for query plans, indexes, maintenance and explicit
                    transactions. Run all stops on the first execution error. Earlier changes may already have
                    committed. Use one browser tab for transactions because another tab can commit or roll back your
                    changes.
                </p>
                <CodeSample language="SQL">EXPLAIN ANALYZE SELECT * FROM sample.books WHERE id = 1;</CodeSample>
            </>
        ),
    },
    {
        path: "/postgres",
        title: "Connect PostgreSQL",
        icon: Database,
        intro: "Use a local Node host to connect the workspace to an existing PostgreSQL database.",
        body: (
            <>
                <h2>Start locally</h2>
                <p>
                    With Node.js 26 and pnpm installed, run these commands from a checkout of the{" "}
                    <a href={repository}>UIDEX repository</a>.
                </p>
                <CodeSample language="SHELL">{`pnpm install --frozen-lockfile
pnpm web`}</CodeSample>
                <p>
                    Open <code>http://localhost:8788</code>. Select <strong>New connection</strong>, enter your host,
                    port, database and credentials, then choose <strong>Test connection</strong>. Save and connect.
                    Verify the session with this statement.
                </p>
                <CodeSample language="SQL">SELECT current_database(), current_user;</CodeSample>
                <p>
                    Sessions start read-only. To write, allow read/write access in the profile and switch modes in the
                    explorer. The database role also needs write permission.
                </p>
                <h2>Use the hosted workspace</h2>
                <p>
                    The <a href="./workspace/">hosted workspace</a> needs a separately running UIDEX backend. Follow the{" "}
                    <a href={repository + "/blob/main/apps/web/README.md#github-pages-frontend"}>API setup guide</a> to
                    allow the frontend origin, then enter the backend URL in the workspace. Keep the host private. It
                    has no user login, and an origin allowlist does not authenticate users.
                </p>
            </>
        ),
    },
    {
        path: "/react",
        title: "Embed in React",
        icon: Braces,
        intro: "Mount a full workspace in a React app and supply a client for each explorer session.",
        body: (
            <>
                <h2>Install the browser packages</h2>
                <CodeSample language="SHELL">
                    pnpm add @uidex-kit/react @uidex-kit/client @uidex-kit/transport-ws
                </CodeSample>
                <h2>Connect a client</h2>
                <p>
                    Get a short-lived token from your host after sign-in. Keep database credentials on the server. Pass
                    the WebSocket URL and token to this helper when opening a session.
                </p>
                <CodeSample language="TYPESCRIPT">{`import { DatabaseClient } from "@uidex-kit/client";
import { connectWebSocket } from "@uidex-kit/transport-ws/browser";

export async function openClient(url: string, token: string) {
    const socket = await connectWebSocket(url, token);
    if (socket.isErr()) throw new Error(socket.error.message);
    return new DatabaseClient(socket.value);
}`}</CodeSample>
                <h2>Render the workspace</h2>
                <CodeSample language="TSX">{`import type { DatabaseClient } from "@uidex-kit/client";
import { DatabaseExplorer } from "@uidex-kit/react";
import "@uidex-kit/react/style.css";

export function Workspace({ client }: { client: DatabaseClient }) {
    return (
        <main data-component="Workspace">
            <DatabaseExplorer client={client} />
        </main>
    );
}`}</CodeSample>
                <p>
                    Keep the client stable across renders and call <code>client.dispose()</code> when the session ends.
                    See the <a href={repository + "/tree/main/apps/playground"}>playground host and browser</a> for a
                    complete example. For an in-browser database, see the{" "}
                    <a href={repository + "/blob/main/apps/pglite/src/client.ts"}>PGlite memory transport</a>.
                </p>
            </>
        ),
    },
    {
        path: "/components",
        title: "Components & themes",
        icon: SlidersHorizontal,
        intro: "Use just the results grid, open SQL in a dialog or adapt the explorer to your app.",
        body: (
            <>
                <h2>Start with a component</h2>
                <p>
                    Open <a href="./storybook/">Storybook</a> and go to{" "}
                    <strong>Results → Standalone grid → Orders</strong>. A <code>ResultGrid</code> takes columns and
                    rows directly. It works without a database client. For a full SQL session inside a modal, use{" "}
                    <code>DatabaseDialog</code>.
                </p>
                <h2>See them together</h2>
                <p>
                    In the <a href="./record-shop/">record shop</a>, filter the inventory by artist, then choose{" "}
                    <strong>Open SQL</strong>. The dialog queries all 24 records independently of the grid filter. Try
                    totaling stock by genre.
                </p>
                <CodeSample language="SQL">{`SELECT genre, sum(stock) AS copies
FROM records
GROUP BY genre
ORDER BY copies DESC;`}</CodeSample>
                <h2>Match your host</h2>
                <p>
                    In Storybook, open <strong>Foundations → Colors</strong> to copy a palette variable. Set the
                    variable on a wrapper around your explorer. Check both light and dark modes. The{" "}
                    <a href={repository + "/blob/main/apps/record-shop/src/style.css"}>shop stylesheet</a> shows a
                    complete palette.
                </p>
            </>
        ),
    },
];
