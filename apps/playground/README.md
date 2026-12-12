# Database playground

The playground runs the embeddable React explorer against a PostgreSQL host. The browser receives an access token. PostgreSQL connection strings stay in the host process.

## Run locally

From the workspace root, install with `pnpm install --frozen-lockfile`. Start a disposable seeded PostgreSQL database with Docker:

```sh
docker run --rm -d --name uidex-playground-postgres \
    -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 \
    -v "$PWD/packages/driver-postgres/test/seed.sql:/docker-entrypoint-initdb.d/seed.sql:ro" postgres:17
```

Start the agent in one terminal. The sample database has distinct reader and writer roles. Omit both writer variables for a read-only host.

```sh
export UIDEX_READER_URL='postgres://uidex_reader:reader@127.0.0.1:55432/postgres'
export UIDEX_WRITER_URL='postgres://uidex_writer:writer@127.0.0.1:55432/postgres'
export UIDEX_READER_TOKEN="$(openssl rand -hex 32)"
export UIDEX_WRITER_TOKEN="$(openssl rand -hex 32)"
printf 'Reader token: %s\nWriter token: %s\n' "$UIDEX_READER_TOKEN" "$UIDEX_WRITER_TOKEN"
pnpm playground:host
```

Run `pnpm playground` in another terminal, open <http://127.0.0.1:5173>, keep the default endpoint and enter the reader or writer token. Both start in read-only mode. The writer can select **PostgreSQL · Read/write**. Select **books** to populate the editor and **Run statement** to read the seeded rows. To shut down, stop the terminals and run `docker stop uidex-playground-postgres`.

## Connect to a remote host

Serve the playground build (`apps/playground/dist`) over HTTPS. On the host, set the role URLs and tokens above, plus the following variables. The browser origin must exactly match an entry in the comma-separated allowlist, including the port when nonstandard.

```sh
export UIDEX_HOST='0.0.0.0' UIDEX_PORT='8787'
export UIDEX_ORIGINS='https://explorer.example.org'
export UIDEX_TLS_CERT='/path/to/fullchain.pem' UIDEX_TLS_KEY='/path/to/key.pem'
pnpm playground:host
```

Enter the externally reachable endpoint, for example `wss://db-agent.example.org:8787/rpc`, in the same playground form. The certificate must be trusted by the browser and cover the endpoint hostname. Plain WS and HTTP origins are supported on loopback for local development.

## Verify

`pnpm test:postgres` covers socket authentication, origin checks and isolation between sessions. With Docker running, install Chromium using `pnpm --filter @uidex-kit/playground exec playwright install chromium`, then run `pnpm test:browser`. This launches the compiled playground and the Node host against disposable PostgreSQL and verifies committed data independently of browser responses.
