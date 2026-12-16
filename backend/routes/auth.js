import { Router } from "express";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { Response } from "../response.js";
import { requireAuth } from "../middleware/requireAuth.js";
import {
    deleteUserAccountRow,
    findAccountById,
    invalidateUserCache,
    upsertUser,
} from "../auth/passport.js";
import { findGuestIdByLoginToken } from "../auth/guestLoginLinks.js";
import { destroyUserSessions } from "../auth/SupabaseSessionStore.js";
import { closeUserSockets } from "../ws/boardSocket.js";
import { pickAccountSettings } from "#shared/accountSettings.js";
import { getAvatar } from "../services/avatarProxy.js";
import { supabase, supabaseAuthFor } from "../supabaseClient.js";
import { resolveBaseURL } from "../utils.js";

/** @import { AuthenticationProvider, ExpressRequest, ExpressResponse, ExpressNext, ExpressUser, SupabaseUser, Board, Guest } from "#shared/types.js" */

const router = Router();
const LOGIN_FAILED_ROUTE = "/login?failed=true";
// Not under /auth — that prefix is reserved for backend routes (see vite.config.js proxy).
const EMAIL_CALLBACK_URL = `${resolveBaseURL("frontend")}/login/callback`;

/**
 * Creates a rate limiter, per IP over 15 minutes. Each limiter keeps its own count.
 * Supabase sees all our requests as one IP.
 * @param {number} limit - Max requests per window
 * @param {string} error - Message sent once the limit is reached
 * @param {Partial<import('express-rate-limit').Options>} [options] - Overrides the defaults
 * @returns {import('express-rate-limit').RateLimitRequestHandler}
 */
function authLimiter(limit, error, options) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error },
        ...options,
    });
}

// Only failed attempts count.
const passwordLimiter = authLimiter(
    10,
    "Too many failed sign-in attempts, please try again later.",
    {
        skipSuccessfulRequests: true,
    },
);
const emailSendLimiter = authLimiter(5, "Too many emails requested, please try again later.");
// Confirm email, reset password and guest login link pages.
const linkLimiter = authLimiter(20, "Too many attempts, please try again later.");
const oauthCallbackLimiter = authLimiter(30, "Too many login attempts, please try again later.");
const guestLinkInfoLimiter = authLimiter(30, "Too many requests, please try again later.");

/**
 * Stashes ?board=<shortId> in the session so it survives the OAuth round-trip; read by loginCallback below.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {void}
 */
function stashBoardRedirect(req, res, next) {
    if (req.query.board) req.session.pendingBoardRedirect = req.query.board;
    else delete req.session.pendingBoardRedirect;
    next();
}

/**
 * Called after a successful login. Redirects to the board stashed by `stashBoardRedirect`, or `/board`.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<void>}
 */
async function loginCallback(req, res) {
    console.log(
        `Hello, ${req.user?.display_name || req.user?.username || "unknown user"} from ${req.user?.provider}! 👋`,
    );
    const board = req.session.pendingBoardRedirect;
    delete req.session.pendingBoardRedirect;
    res.redirect(board ? `/board/${board}` : "/board");
}

/**
 * Creates an authentication callback based on the provider type.
 * @param {AuthenticationProvider} provider A string to the provider.
 * @returns {void}
 */
function authCallback(provider) {
    /**
     * @param {ExpressRequest} req
     * @param {ExpressResponse} res
     * @param {ExpressNext} next
     */
    return function handleAuthCallback(req, res, next) {
        passport.authenticate(
            provider,
            { failureRedirect: LOGIN_FAILED_ROUTE },
            (err, user, info) => {
                if (err) {
                    console.error("OAuth fatal error:", err);
                    return next(err);
                }

                if (!user) {
                    console.error("OAuth login failed:", info);
                    return res.redirect(LOGIN_FAILED_ROUTE);
                }

                req.logIn(user, (loginErr) => {
                    if (loginErr) {
                        console.error("Session login error:", loginErr);
                        return next(loginErr);
                    }
                    return loginCallback(req, res, next);
                });
            },
        )(req, res, next);
    };
}

/**
 * Returns the requesters account's information.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function getRequestIdentity(req, res) {
    const { OK, NO_CONTENT, INTERNAL_SERVER_ERROR } = Response.HttpStatus;

    if (req.isAuthenticated()) {
        let account;
        try {
            account = await findAccountById(req.user.id);
        } catch (error) {
            return Response.send(res, INTERNAL_SERVER_ERROR, { error: error.message });
        }
        return Response.send(res, OK, { user: account });
    } else {
        return Response.send(res, NO_CONTENT, { message: "Requester is not logged in." });
    }
}
/**
 * Owners and guests each keep their own display settings, independent of the board.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function saveAccountSettings(req, res) {
    const { OK, BAD_REQUEST, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const settings = pickAccountSettings(req.body?.settings);
    if (!settings) return Response.send(res, BAD_REQUEST, { error: "Invalid settings." });

    const table = req.user.member_username ? "guests" : "users";
    const { error } = await supabase.from(table).update({ settings }).eq("id", req.user.id);
    if (error) return Response.send(res, INTERNAL_SERVER_ERROR, { error: error.message });

    invalidateUserCache(req.user.id);
    return Response.send(res, OK, { message: "Settings saved." });
}

/**
 * Logout the user.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressNext>}
 */
async function logout(req, res, next) {
    console.log(`Logging out ${req.user.display_name} 🚪`);
    req.logout((err) => {
        if (err) return next(err);
        req.session.destroy((err) => {
            if (err) return next(err);
            res.clearCookie("connect.sid"); // maybe a better way to centeralize all cookies to be a specific key name and not this?
            res.redirect("/"); // back to the homepage
        });
    });
}

/**
 * Delete an account.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function deleteAccount(req, res) {
    const { OK, NO_CONTENT, FORBIDDEN, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    if (!req.isAuthenticated())
        return Response.send(res, NO_CONTENT, { message: "Requester is not logged in." });

    if (req.user.member_username) {
        return Response.send(res, FORBIDDEN, {
            error: "Guests cannot delete themselves.",
        });
    }

    try {
        await deleteUserAccountRow(req.user);
    } catch (err) {
        return Response.send(res, INTERNAL_SERVER_ERROR, {
            message: "Error deleting account: " + err.message,
        });
    }

    return new Promise((resolve) => {
        req.session.destroy((err) => {
            if (err) {
                return resolve(
                    Response.send(res, INTERNAL_SERVER_ERROR, {
                        message: "Error deleting account: " + err,
                    }),
                );
            }
            res.clearCookie("connect.sid");
            resolve(Response.send(res, OK, { message: "Account Deleted" }));
        });
    });
}

/**
 * Builds the profile `upsertUser` expects from a Supabase Auth user.
 * The display name is the part of the email before the `@`.
 * @param {SupabaseUser} supabaseUser `data.user` from a Supabase Auth call
 * @returns {{ id: string, email: string, displayName: string }}
 */
function emailProfileFrom(supabaseUser) {
    return {
        id: supabaseUser.id,
        email: supabaseUser.email,
        displayName: supabaseUser.email.split("@")[0],
    };
}

/**
 * Starts the session and replies with the user.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressUser} user
 * @returns {Promise<ExpressResponse>}
 */
function logInAndRespond(req, res, user) {
    const { OK, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    return new Promise((resolve) => {
        req.logIn(user, (err) => {
            if (err) {
                resolve(Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message }));
            } else {
                resolve(Response.send(res, OK, { user }));
            }
        });
    });
}

/**
 *
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {Guest} guest
 * @returns {Promise<ExpressResponse>}
 */
async function establishGuestSession(req, res, guest) {
    // guest.id is its own generated key, not the Supabase Auth id (that's auth_user_id).
    const { data: updatedGuest, error } = await supabase
        .from("guests")
        .update({ last_login: new Date() })
        .eq("id", guest.id)
        .select()
        .single();
    if (error) throw error;
    return logInAndRespond(req, res, updatedGuest);
}

/**
 * Establish an email session.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {SupabaseUser} supabaseUser
 * @returns {Promise<ExpressResponse>}
 */
async function establishEmailSession(req, res, supabaseUser) {
    const user = await upsertUser(emailProfileFrom(supabaseUser), "email");
    return logInAndRespond(req, res, user);
}

/**
 * Check if we have this email in our records.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function emailExists(req, res) {
    const { BAD_REQUEST, OK, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { email } = req.body;
    if (!email) return Response.send(res, BAD_REQUEST, { error: "Email is required." });
    if (typeof email !== "string" || !email.trim())
        return Response.send(res, BAD_REQUEST, { error: "Email is required" });

    const { data, error } = await supabase
        .from("users")
        .select("id")
        .eq("provider", "email")
        .eq("email", email.trim().toLowerCase())
        .limit(1);
    if (error) return Response.send(res, INTERNAL_SERVER_ERROR, { error: error.message });

    return Response.send(res, OK, { exists: data.length > 0 });
}

/**
 * Sign up using an email and password via email provider.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function emailSignup(req, res) {
    const { BAD_REQUEST, OK, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { email, password } = req.body;
    if (!email || !password) {
        return Response.send(res, BAD_REQUEST, { error: "Email and password are required." });
    }

    const { data, error } = await supabaseAuthFor(req).auth.signUp({
        email,
        password,
        options: { emailRedirectTo: EMAIL_CALLBACK_URL },
    });
    if (error) return Response.send(res, BAD_REQUEST, { error: error.message });

    // No session yet if "Confirm email" is enabled on the Supabase project.
    if (!data.session) {
        return Response.send(res, OK, { confirmationRequired: true });
    }

    try {
        return await establishEmailSession(req, res, data.user);
    } catch (err) {
        return Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

/**
 * Log in using an email and password via email provider.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailLogin(req, res) {
    const { BAD_REQUEST, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { email, password } = req.body;
    if (!email || !password) {
        return Response.send(res, BAD_REQUEST, { error: "Email and password are required." });
    }

    const { data, error } = await supabaseAuthFor(req).auth.signInWithPassword({ email, password });
    // Supabase only reports this once the password checks out, so it doesn't leak which emails exist.
    if (error?.code === "email_not_confirmed") {
        return Response.send(res, UNAUTHORIZED, {
            error: "Please confirm your email before signing in.",
            code: Response.ErrorCode.EMAIL_NOT_CONFIRMED,
        });
    }
    if (error) return Response.send(res, UNAUTHORIZED, { error: "Invalid email or password." });

    try {
        return await establishEmailSession(req, res, data.user);
    } catch (err) {
        return Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

/**
 * Resend the confirmation email.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function emailResendConfirmation(req, res) {
    const { BAD_REQUEST, OK, TOO_MANY_REQUESTS } = Response.HttpStatus;
    const { email } = req.body;
    if (!email) return Response.send(res, BAD_REQUEST, { error: "Email is required." });

    const { error } = await supabaseAuthFor(req).auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: EMAIL_CALLBACK_URL },
    });
    // Mostly Supabase's per-email cooldown, its message says how long to wait.
    if (error) {
        const status = error.status === TOO_MANY_REQUESTS ? TOO_MANY_REQUESTS : BAD_REQUEST;
        return Response.send(res, status, { error: error.message });
    }

    return Response.send(res, OK, { message: "Confirmation email sent." });
}

// With token_hash in the email template, nothing is consumed until the user clicks confirm on our callback page.
const VERIFY_OTP_TYPES = new Set(["email", "signup", "magiclink"]);

/**
 * Confirms an email link by its `token_hash` and starts the session.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailVerify(req, res) {
    const { BAD_REQUEST, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { token_hash, type } = req.body;
    if (!token_hash || !VERIFY_OTP_TYPES.has(type)) {
        return Response.send(res, BAD_REQUEST, { error: "Invalid confirmation link." });
    }

    const { data, error } = await supabaseAuthFor(req).auth.verifyOtp({ token_hash, type });
    if (error || !data?.user) {
        return Response.send(res, UNAUTHORIZED, { error: "Invalid or expired link." });
    }

    try {
        await establishEmailSession(req, res, data.user);
    } catch (err) {
        Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

/**
 * Sends a password reset email.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailForgotPassword(req, res) {
    const { BAD_REQUEST, OK, TOO_MANY_REQUESTS } = Response.HttpStatus;
    const { email } = req.body;
    if (!email) return Response.send(res, BAD_REQUEST, { error: "Email is required." });

    const { error } = await supabaseAuthFor(req).auth.resetPasswordForEmail(email, {
        redirectTo: EMAIL_CALLBACK_URL,
    });
    if (error) {
        const status = error.status === TOO_MANY_REQUESTS ? TOO_MANY_REQUESTS : BAD_REQUEST;
        return Response.send(res, status, { error: error.message });
    }

    Response.send(res, OK, { message: "Password reset email sent." });
}

// in case suapbase rejects the new password and the user has to pick another one.
const PASSWORD_RECOVERY_WINDOW_MS = 15 * 60 * 1000;

/**
 * Sets a new password from a recovery link, then signs out all of the user's sessions and logs them back in.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailResetPassword(req, res) {
    const { BAD_REQUEST, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { token_hash, password, email } = req.body;
    if (!password) return Response.send(res, BAD_REQUEST, { error: "Password is required." });

    if (token_hash) {
        const { data, error } = await supabaseAuthFor(req).auth.verifyOtp({
            token_hash,
            type: "recovery",
        });
        // The reset page shows the link's email, so it has to be this account's.
        const emailMismatch =
            email && String(email).toLowerCase() !== data?.user?.email?.toLowerCase();
        if (error || !data?.user || emailMismatch) {
            return Response.send(res, UNAUTHORIZED, { error: "Invalid or expired link." });
        }
        req.session.passwordRecovery = {
            userId: data.user.id,
            expiresAt: Date.now() + PASSWORD_RECOVERY_WINDOW_MS,
        };
    }

    const recovery = req.session.passwordRecovery;
    if (!recovery || recovery.expiresAt < Date.now()) {
        delete req.session.passwordRecovery;
        return Response.send(res, UNAUTHORIZED, { error: "Invalid or expired link." });
    }

    const { data, error } = await supabase.auth.admin.updateUserById(recovery.userId, { password });
    if (error) {
        return Response.send(res, BAD_REQUEST, {
            error: error.message,
            code: Response.ErrorCode.PASSWORD_REJECTED,
        });
    }

    delete req.session.passwordRecovery;
    try {
        const user = await upsertUser(emailProfileFrom(data.user), "email");
        // deletes all sessions that got in using that password, get deleted boozoo.
        await destroyUserSessions(user.id);
        closeUserSockets(user.id, "Your password was changed, please sign in again.");
        await logInAndRespond(req, res, user);
    } catch (err) {
        return Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

// Unless we want this feature, it's disabled for now.
const MAGIC_LINK_ENABLED = false;

/**
 * Sends a magic sign-in link, while `MAGIC_LINK_ENABLED` is `true`.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailMagicLink(req, res) {
    const { BAD_REQUEST, OK, SERVICE_UNAVAILABLE, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    if (!MAGIC_LINK_ENABLED) {
        return Response.send(res, SERVICE_UNAVAILABLE, {
            error: "Magic link sign-in is not available right now.",
            code: Response.ErrorCode.FEATURE_DISABLED,
        });
    }

    const { email } = req.body;
    if (!email) return Response.send(res, BAD_REQUEST, { error: "Email is required." });

    const { error } = await supabaseAuthFor(req).auth.signInWithOtp({
        email,
        options: { emailRedirectTo: EMAIL_CALLBACK_URL },
    });
    if (error) return Response.send(res, INTERNAL_SERVER_ERROR, { error: error.message });

    Response.send(res, OK, { message: "Magic link sent, check your email." });
}

/**
 * Accepts either a bare short id "asdfghjk" or a full pasted board link.
 * @param {unknown} input
 * @returns {string | null} The board's short id
 */
function extractBoardShortId(input) {
    if (!input || typeof input !== "string") return null;
    const trimmed = input.trim();
    const match = trimmed.match(/\/(?:app|board)\/([a-zA-Z0-9]+)/);
    return match ? match[1] : trimmed || null;
}

/**
 * Finds a board by its short id.
 * @param {string | null} shortId
 * @returns {Promise<Board | null>} The board or null if not found
 */
async function findBoardByShortId(shortId) {
    if (!shortId) return null;
    const { data } = await supabase.from("boards").select().eq("short_id", shortId).maybeSingle();
    return data ?? null;
}

/**
 * Login for board-guest accounts, using their username, password and board link.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function guestLogin(req, res) {
    const { BAD_REQUEST, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { username, password, board } = req.body;
    const boardShortId = extractBoardShortId(board);
    if (!username || !password || !boardShortId) {
        return Response.send(res, BAD_REQUEST, {
            error: "Username, password, and the board link are required.",
        });
    }

    const homeBoard = await findBoardByShortId(boardShortId);

    const invalidCredentials = () =>
        Response.send(res, UNAUTHORIZED, { error: "Invalid username, password, or board link." });
    if (!homeBoard) return invalidCredentials();

    const { data: guest, error: lookupError } = await supabase
        .from("guests")
        .select("*")
        .eq("member_username", username)
        .eq("home_board_id", homeBoard.id)
        .maybeSingle();
    if (lookupError || !guest) return invalidCredentials();

    // Guests have no email of their own, only their Supabase Auth user does, fetched here since
    // signInWithPassword needs it and we don't store it on our side.
    const { data: authUser, error: authLookupError } = await supabase.auth.admin.getUserById(
        guest.auth_user_id,
    );
    if (authLookupError || !authUser?.user) return invalidCredentials();

    const { error } = await supabaseAuthFor(req).auth.signInWithPassword({
        email: authUser.user.email,
        password,
    });
    if (error) return invalidCredentials();

    try {
        await establishGuestSession(req, res, guest);
    } catch (err) {
        Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

const INVALID_GUEST_LINK =
    "This login link doesn't work anymore. Ask the board owner for a new one.";

/**
 * The guest a login link belongs to, or null. Only works on the guest's own board.
 * @param {Board} boardData - The board the link is for
 * @param {string} token - Login link token
 * @returns {Promise<Guest | null>}
 */
async function findLinkGuest(boardData, token) {
    const guestId = await findGuestIdByLoginToken(token);
    if (!guestId) return null;

    const { data: guest } = await supabase
        .from("guests")
        .select("id, display_name, avatar_url")
        .eq("id", guestId)
        .eq("home_board_id", boardData.id)
        .maybeSingle();
    return guest;
}

/**
 * Who a login link belongs to and which board it's for, shown before signing in.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function guestLinkInfo(req, res) {
    const { OK, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    try {
        const boardData = await findBoardByShortId(extractBoardShortId(req.body.board));
        const guest = boardData && (await findLinkGuest(boardData, req.body.token));
        if (!guest) return Response.send(res, UNAUTHORIZED, { error: INVALID_GUEST_LINK });
        console.log({
            board: { name: boardData.name },
            guest: { id: guest.id, displayName: guest.display_name, avatarURL: guest.avatar_url },
        });
        Response.send(res, OK, {
            board: { name: boardData.name },
            guest: { id: guest.id, displayName: guest.display_name, avatarURL: guest.avatar_url },
        });
    } catch (err) {
        Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

/**
 * Login for board-guest accounts with their login link.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function guestLinkLogin(req, res) {
    const { UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    try {
        const boardData = await findBoardByShortId(extractBoardShortId(req.body.board));
        const guest = boardData && (await findLinkGuest(boardData, req.body.token));
        if (!guest) return Response.send(res, UNAUTHORIZED, { error: INVALID_GUEST_LINK });
        await establishGuestSession(req, res, guest);
    } catch (err) {
        Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

/**
 * Starts an email session from a Supabase `access_token`.
 * The token comes from the URL fragment, which never reaches the server directly.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse | void>}
 */
async function emailSession(req, res) {
    const { BAD_REQUEST, UNAUTHORIZED, INTERNAL_SERVER_ERROR } = Response.HttpStatus;
    const { access_token } = req.body;
    if (!access_token) return Response.send(res, BAD_REQUEST, { error: "Missing access token." });

    const { data, error } = await supabaseAuthFor(req).auth.getUser(access_token);
    if (error || !data?.user) {
        return Response.send(res, UNAUTHORIZED, { error: "Invalid or expired link." });
    }

    try {
        await establishEmailSession(req, res, data.user);
    } catch (err) {
        Response.send(res, INTERNAL_SERVER_ERROR, { error: err.message });
    }
}

router.get("/me", getRequestIdentity);
router.post("/settings", requireAuth, saveAccountSettings);
router.get("/logout", requireAuth, logout);
router.get("/avatar", getAvatar);
router.delete("/deleteAccount", deleteAccount);

// Login routes only limited through the callback
router.get(
    "/steam",
    stashBoardRedirect,
    passport.authenticate("steam", { failureRedirect: LOGIN_FAILED_ROUTE }),
);
router.get(
    "/google",
    stashBoardRedirect,
    passport.authenticate("google", {
        failureRedirect: LOGIN_FAILED_ROUTE,
        scope: ["profile", "openid"],
    }),
);
router.get(
    "/discord",
    stashBoardRedirect,
    passport.authenticate("discord", { failureRedirect: LOGIN_FAILED_ROUTE }),
);

// Email login (password + magic link), built on Supabase Auth
router.post("/email/exists", emailExists);
router.post("/email/signup", emailSendLimiter, emailSignup);
router.post("/email/login", passwordLimiter, emailLogin);
router.post("/email/magic-link", emailSendLimiter, emailMagicLink);
router.post("/email/session", emailSession);
router.post("/email/resend", emailSendLimiter, emailResendConfirmation);
router.post("/email/verify", linkLimiter, emailVerify);
router.post("/email/forgot-password", emailSendLimiter, emailForgotPassword);
router.post("/email/reset-password", linkLimiter, emailResetPassword);

router.post("/guest/login", passwordLimiter, guestLogin);
router.post("/guest/link", linkLimiter, guestLinkLogin);
// POST so the token stays out of URLs and logs.
router.post("/guest/link/info", guestLinkInfoLimiter, guestLinkInfo);

// Strategy callbacks
// Google and Discord - if renamed, update accordingly in the respective developer portal
router.get("/steam/return", oauthCallbackLimiter, authCallback("steam"));
router.get("/google/callback", oauthCallbackLimiter, authCallback("google"));
router.get("/discord/callback", oauthCallbackLimiter, authCallback("discord"));

export default router;
