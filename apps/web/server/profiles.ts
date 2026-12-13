import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { closeSync, constants, fchmodSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface Profile {
    id: string;
    name: string;
    host: string;
    port: number;
    database: string;
    username: string;
    remember: boolean;
    tls: boolean;
    writable: boolean;
}

export class RequestError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export function object(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value))
        throw new RequestError(400, "Expected a JSON object.");
    return value as Record<string, unknown>;
}

function field(input: Record<string, unknown>, name: string) {
    const value = input[name];
    if (typeof value !== "string" || !value.trim() || value.length > 512 || value.includes("\0"))
        throw new RequestError(400, `Enter a valid ${name}.`);
    return value.trim();
}

function parseProfile(input: Record<string, unknown>, id: string): Profile {
    const { port, remember, tls, writable = false } = input;
    if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535)
        throw new RequestError(400, "Enter a port between 1 and 65535.");
    if (typeof remember !== "boolean" || typeof tls !== "boolean" || typeof writable !== "boolean")
        throw new RequestError(400, "Invalid connection options.");
    return {
        id,
        name: field(input, "name"),
        host: field(input, "host"),
        port,
        database: field(input, "database"),
        username: field(input, "username"),
        remember,
        tls,
        writable,
    };
}

function target(profile: Profile) {
    return JSON.stringify([profile.id, profile.host, profile.port, profile.database, profile.username, profile.tls]);
}

function keyFile(dir: string) {
    const path = join(dir, "credentials.key");
    try {
        writeFileSync(path, randomBytes(32), { flag: "wx", mode: 0o600 });
    } catch (cause) {
        if (!(cause instanceof Error && "code" in cause && cause.code === "EEXIST")) throw cause;
    }
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
        fchmodSync(fd, 0o600);
        const key = readFileSync(fd);
        if (key.length !== 32) throw new Error("Invalid credential key.");
        return key;
    } finally {
        closeSync(fd);
    }
}

export function openProfiles(dir: string) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const key = keyFile(dir);
    const path = join(dir, "profiles.sqlite");
    const fd = openSync(path, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
    try {
        fchmodSync(fd, 0o600);
    } finally {
        closeSync(fd);
    }
    const db = new DatabaseSync(path);
    db.exec("CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, secret BLOB)");
    function metadata(value: unknown, id: unknown) {
        if (typeof value !== "string" || typeof id !== "string") throw new Error("Invalid stored profile.");
        return parseProfile(object(JSON.parse(value)), id);
    }
    function get(id: string) {
        const row = db.prepare("SELECT * FROM profiles WHERE id = ?").get(id);
        if (!row) throw new RequestError(404, "Connection profile not found.");
        return { profile: metadata(row.metadata, id), secret: row.secret };
    }
    function credentials(profile: Profile, password: unknown, old?: ReturnType<typeof get>) {
        if (password !== undefined) {
            if (typeof password !== "string" || password.length > 8192 || password.includes("\0"))
                throw new RequestError(400, "Invalid password.");
            return password;
        }
        if (!(old?.secret instanceof Uint8Array)) return "";
        if (target(profile) !== target(old.profile))
            throw new RequestError(400, "Enter the password for the changed connection.");
        const bytes = Buffer.from(old.secret);
        const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
        decipher.setAAD(Buffer.from(target(profile)));
        decipher.setAuthTag(bytes.subarray(12, 28));
        return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString();
    }
    function encrypt(profile: Profile, password: string) {
        const iv = randomBytes(12);
        const cipher = createCipheriv("aes-256-gcm", key, iv);
        cipher.setAAD(Buffer.from(target(profile)));
        const bytes = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
        return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
    }
    return {
        list: () =>
            db
                .prepare("SELECT id,metadata FROM profiles ORDER BY rowid")
                .all()
                .map((row) => metadata(row.metadata, row.id)),
        save(input: Record<string, unknown>, id?: string) {
            const old = id === undefined ? undefined : get(id);
            const profile = parseProfile(input, id ?? randomUUID());
            const secret = profile.remember ? encrypt(profile, credentials(profile, input.password, old)) : null;
            db.prepare(
                "INSERT INTO profiles (id, metadata, secret) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET metadata=excluded.metadata, secret=excluded.secret",
            ).run(profile.id, JSON.stringify(profile), secret);
            return profile;
        },
        test(input: Record<string, unknown>) {
            const old = typeof input.id === "string" ? get(input.id) : undefined;
            const profile = parseProfile(input, old?.profile.id ?? "");
            return { profile, password: credentials(profile, input.password, old) };
        },
        session(id: unknown, password: unknown) {
            if (typeof id !== "string") throw new RequestError(400, "Choose a connection profile.");
            const old = get(id);
            return { profile: old.profile, password: credentials(old.profile, password, old) };
        },
        remove(id: string) {
            if (!db.prepare("DELETE FROM profiles WHERE id=?").run(id).changes)
                throw new RequestError(404, "Connection profile not found.");
        },
        close: () => {
            db.close();
        },
    };
}
