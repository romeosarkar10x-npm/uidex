export function normalizeOrigin(value: string) {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Enter a full URL, including https:// or http://.");
    }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
        (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
    )
        throw new Error(
            "Use an HTTPS origin or a local HTTP origin, with an optional port and no path or credentials.",
        );
    return url.origin;
}
