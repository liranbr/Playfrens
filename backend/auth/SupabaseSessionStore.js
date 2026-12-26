import { Store } from "express-session";
import { supabase } from "../supabaseClient.js";

/** @import { SessionData } from "express-session" */

const DEFAULT_PRUNE_INTERVAL = 15 * 60 * 1000; // 15 Minutes

// Short cache for get(), since it runs on every request.
// destroy() clears entries immediately so logout isn't delayed.
const SESSION_CACHE_LIFETIME_SECS = 120; // 2 minutes
/** @type {Map<string, { sess: SessionData, expiresAt: number }>} */
const sessionCache = new Map(); // sid -> { sess, expiresAt }

/** Sweeps expired entries on every write instead of a timer, so lapsed sessions don't last forever. */
function pruneSessionCache() {
    const now = Date.now();
    for (const [sid, entry] of sessionCache) {
        if (entry.expiresAt <= now) sessionCache.delete(sid);
    }
}

/**
 * Signs a user out on every device.
 * @param {string} userId
 * @returns {Promise<void>}
 */
export async function destroyUserSessions(userId) {
    for (const [sid, entry] of sessionCache) {
        if (entry.sess?.passport?.user === userId) sessionCache.delete(sid);
    }
    const { error } = await supabase.from("sessions").delete().eq("sess->passport->>user", userId);
    if (error) throw error;
}

/** `express-session` Store backed by Supabase */
export class SupabaseSessionStore extends Store {
    /**
     * @param {Object} [options]
     * @param {number} [options.pruneIntervalMs] How often expired sessions are deleted, 15 minutes by default
     */
    constructor({ pruneIntervalMs = DEFAULT_PRUNE_INTERVAL } = {}) {
        super();
        this.pruneTimer = setInterval(() => this.#pruneExpired(), pruneIntervalMs);
        this.pruneTimer.unref();
    }

    /**
     * Deletes expired sessions from the table, runs on the prune timer.
     * @returns {Promise<void>}
     */
    async #pruneExpired() {
        const { error } = await supabase
            .from("sessions")
            .delete()
            .lt("expires", new Date().toISOString());
        if (error) console.error("Failed to prune expired sessions:", error);
    }

    /**
     * Gets a session by its id, from the short cache.
     * @param {string} sid
     * @param {(err: any, session?: SessionData | null) => void} callback
     * @returns {void}
     */
    get(sid, callback) {
        const cached = sessionCache.get(sid);
        if (cached && cached.expiresAt > Date.now()) return callback(null, cached.sess);

        supabase
            .from("sessions")
            .select("sess, expires")
            .eq("sid", sid)
            .maybeSingle()
            .then(({ data, error }) => {
                if (error) return callback(error);
                if (!data || new Date(data.expires) <= new Date()) return callback(null, null);
                pruneSessionCache();
                sessionCache.set(sid, {
                    sess: data.sess,
                    expiresAt: Date.now() + SESSION_CACHE_LIFETIME_SECS * 1000,
                });
                callback(null, data.sess);
            }, callback);
    }

    /**
     * Creates or updates a session.
     * @param {string} sid
     * @param {SessionData} session
     * @param {(err?: any) => void} callback
     * @returns {void}
     */
    set(sid, session, callback) {
        supabase
            .from("sessions")
            .upsert({
                sid,
                sess: session,
                expires: new Date(session.cookie.expires).toISOString(),
            })
            .then(({ error }) => callback(error ?? null), callback);
    }

    /**
     * Deletes a session, and drops it from the cache.
     * @param {string} sid
     * @param {(err?: any) => void} callback
     * @returns {void}
     */
    destroy(sid, callback) {
        sessionCache.delete(sid);
        supabase
            .from("sessions")
            .delete()
            .eq("sid", sid)
            .then(({ error }) => callback(error ?? null), callback);
    }

    /**
     * Resets a session's expiry. Update only, so a destroyed session can't come back.
     * @param {string} sid
     * @param {SessionData} session
     * @param {(err?: any) => void} callback
     * @returns {void}
     */
    touch(sid, session, callback) {
        supabase
            .from("sessions")
            .update({ sess: session, expires: new Date(session.cookie.expires).toISOString() })
            .eq("sid", sid)
            .then(({ error }) => callback(error ?? null), callback);
    }
}
