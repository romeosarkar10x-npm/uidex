import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { startHost } from "../server/http.ts";
import { openProfiles } from "../server/profiles.ts";

const input = {
    name: "Example",
    host: "127.0.0.1",
    port: 5432,
    database: "demo",
    username: "reader",
    remember: true,
    tls: true,
    password: "example-password-unique",
};

test("saved profiles restore remembered passwords only for their original connection", ({ onTestFinished }) => {
    const dir = mkdtempSync(join(tmpdir(), "uidex-profiles-"));
    onTestFinished(() => {
        rmSync(dir, { recursive: true, force: true });
    });
    let db = openProfiles(dir);
    const profile = db.save(input);
    expect(profile).not.toHaveProperty("password");
    expect(profile.writable).toBe(false);
    db.close();
    db = openProfiles(dir);
    try {
        expect(db.list()).toEqual([profile]);
        expect(db.session(profile.id, undefined).password).toBe(input.password);
        expect(readFileSync(join(dir, "profiles.sqlite")).includes(input.password)).toBe(false);
        expect(statSync(join(dir, "credentials.key")).mode & 0o777).toBe(0o600);
        expect(statSync(join(dir, "profiles.sqlite")).mode & 0o777).toBe(0o600);
        expect(() => db.test({ ...profile, host: "another-host" })).toThrow("changed connection");
        expect(() => db.save({ ...profile, tls: false }, profile.id)).toThrow("changed connection");
        db.save({ ...profile, name: "Renamed" }, profile.id);
        expect(db.test({ ...profile }).password).toBe(input.password);
        db.save({ ...profile, remember: false }, profile.id);
        expect(db.session(profile.id, undefined).password).toBe("");
        expect(db.session(profile.id, "temporary").password).toBe("temporary");
        db.remove(profile.id);
        expect(db.list()).toEqual([]);
    } finally {
        db.close();
    }
});

test("local API checks the request origin and never returns passwords", async ({ onTestFinished }) => {
    const dir = mkdtempSync(join(tmpdir(), "uidex-web-host-"));
    const host = await startHost({ dir, dist: join(dir, "dist"), port: 0 });
    onTestFinished(async () => {
        await host.close();
        rmSync(dir, { recursive: true, force: true });
    });
    const endpoint = host.origin + "/api/profiles";
    const headers = { "Content-Type": "application/json", Origin: host.origin };
    const post = { method: "POST", body: JSON.stringify(input) };
    expect((await fetch(endpoint, { ...post, headers: { ...headers, Origin: "https://example.org" } })).status).toBe(
        403,
    );
    expect((await fetch(endpoint, { ...post, headers: { "Content-Type": "application/json" } })).status).toBe(403);
    const foreignHost = await new Promise<number | undefined>((done, reject) => {
        get(endpoint, { headers: { Host: "example.org" } }, (response) => {
            response.resume();
            done(response.statusCode);
        }).on("error", reject);
    });
    expect(foreignHost).toBe(403);
    const saved = await fetch(endpoint, { ...post, headers });
    expect(saved.status).toBe(200);
    expect(await saved.json()).not.toHaveProperty("password");
    const list = await fetch(endpoint);
    expect(await list.json()).toMatchObject([{ name: input.name, remember: true }]);
});

test("only configured frontend origins can use the cross-origin API", async ({ onTestFinished }) => {
    const dir = mkdtempSync(join(tmpdir(), "uidex-cors-"));
    const origin = "https://example.github.io";
    const host = await startHost({ dir, port: 0, allowedOrigins: [origin] });
    onTestFinished(async () => {
        await host.close();
        rmSync(dir, { recursive: true, force: true });
    });
    const url = host.origin + "/api/profiles";
    const headers = {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
    };
    const preflight = await fetch(url, { method: "OPTIONS", headers });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(preflight.headers.get("Access-Control-Allow-Methods")).toContain("DELETE");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Content-Type");
    for (const method of ["GET", "OPTIONS", "DELETE"]) {
        const denied = await fetch(url, { method, headers: { ...headers, Origin: origin + ".example.org" } });
        expect(denied.status).toBe(403);
        expect(denied.headers.has("Access-Control-Allow-Origin")).toBe(false);
    }
    const invalid = await fetch(url, { method: "POST", headers: { Origin: origin } });
    expect(invalid.status).toBe(415);
    expect(invalid.headers.get("Access-Control-Allow-Origin")).toBe(origin);
});
