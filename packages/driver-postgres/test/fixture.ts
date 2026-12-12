import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const run = promisify(execFile);

export async function startPostgres() {
    const { stdout } = await run("docker", [
        "run",
        "--rm",
        "-d",
        "-e",
        "POSTGRES_PASSWORD=postgres",
        "-p",
        "127.0.0.1::5432",
        "postgres:17",
    ]);
    const container = stdout.trim();
    const stop = async () => {
        await run("docker", ["stop", "--time", "1", container]);
    };
    try {
        const exposed = await run("docker", ["port", container, "5432/tcp"]);
        const port = Number(exposed.stdout.trim().split(":").at(-1));
        const config = { host: "127.0.0.1", port, user: "postgres", password: "postgres", database: "postgres" };
        const pool = new pg.Pool(config);
        try {
            for (let attempt = 0; ; attempt++) {
                try {
                    await pool.query("SELECT 1");
                    break;
                } catch (error) {
                    if (attempt >= 100) throw error;
                    await delay(100);
                }
            }
            await pool.query(await readFile(new URL("./seed.sql", import.meta.url), "utf8"));
        } catch (error) {
            await pool.end();
            throw error;
        }
        return {
            pool,
            reader: { ...config, user: "uidex_reader", password: "reader" },
            writer: { ...config, user: "uidex_writer", password: "writer" },
            async close() {
                try {
                    await pool.end();
                } finally {
                    await stop();
                }
            },
        };
    } catch (error) {
        await stop();
        throw error;
    }
}
