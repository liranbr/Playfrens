const env = process.env;

export class ConsoleColors {
    static Reset = "\x1b[0m";
    static Bright = "\x1b[1m";
    static Dim = "\x1b[2m";
    static Underscore = "\x1b[4m";
    static Blink = "\x1b[5m";
    static Reverse = "\x1b[7m";
    static Hidden = "\x1b[8m";

    static FgBlack = "\x1b[30m";
    static FgRed = "\x1b[31m";
    static FgGreen = "\x1b[32m";
    static FgYellow = "\x1b[33m";
    static FgBlue = "\x1b[34m";
    static FgMagenta = "\x1b[35m";
    static FgCyan = "\x1b[36m";
    static FgWhite = "\x1b[37m";

    static BgBlack = "\x1b[40m";
    static BgRed = "\x1b[41m";
    static BgGreen = "\x1b[42m";
    static BgYellow = "\x1b[43m";
    static BgBlue = "\x1b[44m";
    static BgMagenta = "\x1b[45m";
    static BgCyan = "\x1b[46m";
    static BgWhite = "\x1b[47m";

    static link = "a";
    static success = ConsoleColors.FgRGB(191, 255, 0);
    static url = ConsoleColors.FgRGB(255, 165, 0);

    static FgRGB(r, g, b) {
        return `\x1b[38;2;${r};${g};${b}m`;
    }
    static BgRGB(r, g, b) {
        return `\x1b[48;2;${r};${g};${b}m`;
    }
}

// The app's public URL, distinct from DOMAIN/BACKEND_PORT, which is just the bind address.
export function resolveBaseURL() {
    return env.BASE_URL;
}

export function strToBool(s) {
    const value = s.toLowerCase();
    const n = Number(s);
    return ["true", "1", "yes", "t", "y"].includes(value) || (!isNaN(n) && n > 0);
}

export function includesAny(array, values) {
    if (!Array.isArray(values)) return array.includes(values);
    return values.some((v) => array.includes(v));
}

export function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Turns a name into a login safe handle, e.g. "Sa m   i 👋" -> "sa-m-i".
 * @param {string} name
 * @returns {string}
 */
export function slugifyUsername(name) {
    return (name ?? "")
        .normalize("NFKD")
        .trim()
        .toLowerCase()
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 24);
}

export async function isImageUrlValid(url) {
    try {
        const res = await fetch(url, { method: "HEAD" });
        return res.ok && res.headers.get("content-type")?.startsWith("image/");
    } catch {
        return false;
    }
}

/**
 * Logs every route a Router mounts, reading it straight off the Router's own internal stack.
 * @param {string} prefix - path the router is mounted at like "/api/steam"
 * @param {import('express').Router} router
 * @param {string} label - heading printed above the group, should be the router's file name
 */
export function logRoutes(prefix, router, label) {
    const { FgYellow, FgCyan, FgGreen, Reset, FgRGB } = ConsoleColors;
    console.log(`${FgYellow}${label}${Reset}`);
    for (const layer of router.stack) {
        if (!layer.route) continue;
        const routePath = layer.route.path === "/" ? "" : layer.route.path;
        for (const routeLayer of layer.route.stack) {
            const name = routeLayer.handle.name?.replace(/^bound\s*/, "") || "anonymous";
            console.log(
                `  ${FgCyan}[${name}]${Reset} ${FgGreen}${routeLayer.method.toUpperCase()} ${FgRGB(255, 165, 0)}${resolveBaseURL()}${prefix}${routePath}${Reset}`,
            );
        }
    }
}

