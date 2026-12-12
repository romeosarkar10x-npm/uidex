import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { postgresDriver } from "@uidex-kit/driver-postgres";
import { listenWebSocket } from "@uidex-kit/transport-ws/node";

function required(name: string) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing ${name}`);
    return value;
}

const readerSecret = required("UIDEX_READER_TOKEN");
const writerSecret = process.env.UIDEX_WRITER_TOKEN;
const writeUrl = process.env.UIDEX_WRITER_URL;
if (Boolean(writerSecret) !== Boolean(writeUrl) || readerSecret === writerSecret)
    throw new Error("Configure a separate writer token and database URL together");
const digest = (secret: string) => createHash("sha256").update(secret).digest();
const readerToken = digest(readerSecret);
const writerToken = writerSecret && digest(writerSecret);
const readOnly = postgresDriver({ connectionString: required("UIDEX_READER_URL") });
const reader = new Map([["PostgreSQL", { readOnly }]]);
const writer =
    writeUrl && new Map([["PostgreSQL", { readOnly, readWrite: postgresDriver({ connectionString: writeUrl }) }]]);
const useTls = process.env.UIDEX_TLS_CERT || process.env.UIDEX_TLS_KEY;
const host = process.env.UIDEX_HOST ?? "127.0.0.1";
const agent = await listenWebSocket({
    host,
    port: Number(process.env.UIDEX_PORT ?? 8787),
    origins: (process.env.UIDEX_ORIGINS ?? "http://127.0.0.1:5173").split(",").map((origin) => origin.trim()),
    ...(useTls && {
        tls: { cert: readFileSync(required("UIDEX_TLS_CERT")), key: readFileSync(required("UIDEX_TLS_KEY")) },
    }),
    authenticate(token) {
        const candidate = digest(token);
        if (writer && writerToken && timingSafeEqual(candidate, writerToken)) return writer;
        if (timingSafeEqual(candidate, readerToken)) return reader;
        return undefined;
    },
});
console.log(
    `Listening at ${useTls ? "wss" : "ws"}://${host.includes(":") ? "[" + host + "]" : host}:${String(agent.port)}/rpc`,
);
const close = () => {
    void agent.close().catch(() => {
        process.exitCode = 1;
    });
};
process.once("SIGINT", close);
process.once("SIGTERM", close);
