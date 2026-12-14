# Local PostgreSQL workspace

Use Node.js 26.5.1 and pnpm 12.21.0. From the repository root, run `pnpm install` once. Start the app with:

```sh
pnpm web
```

Open the local address printed by the host (by default `http://localhost:8788`). The command builds the browser app and starts a Node server bound to loopback. Stop it with Ctrl+C.

Select **New connection** and enter a name, host, port, database, username and optional password for an existing PostgreSQL database. Choose **Use TLS** for a server with a trusted certificate. **Test connection** checks the settings against PostgreSQL. Select **Save connection**, then **Connect** to browse tables and run SQL.

The workspace URL includes the saved connection ID. Bookmark it, refresh it, or open it in another browser using the same UIDEX host to reconnect. Profiles with a remembered password open automatically. Other profiles prompt for their password. Refreshing restores this browser’s SQL drafts and opens a new database session.

Each workspace opens read-only. To enable writes, select **Allow read/write access** in the profile, connect, and choose **Read/write** from the explorer’s connection menu. The PostgreSQL role also needs permission to perform the operation.

Open **Connections** to add, edit, delete or switch profiles. The current workspace stays available through **Back to workspace** if the new connection fails. Finish or stop an active query before switching databases.

## Local storage

The host stores profiles in `$XDG_DATA_HOME/uidex-kit` or `~/.local/share/uidex-kit` when `XDG_DATA_HOME` is unset. **Remember password on this computer** stores an AES-256-GCM encrypted password in `profiles.sqlite`. The host keeps the encryption key alongside it in `credentials.key`. Both files are restricted to the account running the host on systems that support POSIX file modes. A process that can read both files can recover remembered passwords.

With the checkbox cleared, the app uses the password entered in the form for the first connection attempt and prompts on later connections. A blank password supports PostgreSQL servers configured for passwordless access. The browser stores SQL drafts separately for each profile.

Set `UIDEX_PORT` to change the listening port or `UIDEX_DATA_DIR` to choose a different directory for the profiles and encryption key.

```sh
UIDEX_PORT=8790 UIDEX_DATA_DIR="$HOME/.uidex-dev" pnpm web
```
