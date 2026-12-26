import { createContext, useContext } from "react";
import { makeAutoObservable, reaction, runInAction } from "mobx";
import { globalBoardStore, globalSettingsStore } from "@/stores";
import { ErrorCode, HttpStatus } from "#shared/http.js";
import { debounce, toastError } from "@/Utils";

export class UserStore {
    /**
     * Only public profile details
     * @type {{ provider: string, id: string, displayName: string, avatar: string, createdAt: Date, isGuest: boolean } | undefined}
     */
    userInfo = undefined;
    loading = true;
    #accountSettings = {};
    #watchingAccountSettings = false;
    #saveTimers = {};

    constructor() {
        makeAutoObservable(this);
        this.getUser()
            // load board data if logged in, otherwise try the URL's board as a public read only view
            .then(() => (this.userInfo ? this.populateStores() : globalBoardStore.populatePublic()))
            .then(() =>
                runInAction(() => {
                    this.loading = false;
                }),
            );

        // Verify with the server whenever the tab becomes active again, since a cached tab
        // can still show as "logged in" state after a logout that happened elsewhere in the meantime.
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") this.getUser();
        });
        window.addEventListener("pageshow", (event) => {
            if (event.persisted) this.getUser();
        });

        // Catch session invalidation the moment any request discovers it, not just on focus.
        // Only reacts to the backend's own NOT_AUTHENTICATED code (see Response.sendUnauthenticated) -
        // other 401s (e.g. a private Steam profile in steam.js) carry a different code and are left alone.
        const originalFetch = window.fetch;
        window.fetch = async (...args) => {
            const response = await originalFetch(...args);
            if (response.status === HttpStatus.UNAUTHORIZED) {
                const body = await response
                    .clone()
                    .json()
                    .catch(() => null);
                if (body?.code === ErrorCode.NOT_AUTHENTICATED) {
                    runInAction(() => {
                        this.userInfo = undefined;
                    });
                }
            }
            return response;
        };
    }

    async getUser() {
        try {
            const res = await fetch("/auth/me", { credentials: "include" });
            // Invalid response, or '204 no content' = no user data, or '401 unauthorized'= for steam users
            if (
                !res.ok ||
                res.status === HttpStatus.NO_CONTENT ||
                res.status === HttpStatus.UNAUTHORIZED
            ) {
                throw new Error(res.statusText);
            }
            const data = await res.json();
            const user = data?.user;
            this.#accountSettings = user?.settings ?? {};
            runInAction(() => {
                this.userInfo = {
                    provider: user?.provider,
                    id: user?.id,
                    displayName: user?.display_name,
                    // Proxied server-side (backend/routes/auth.js) instead of hotlinking the provider's
                    // URL directly. `u` just busts the browser cache on account switches.
                    avatar: user?.avatar_url ? `/auth/avatar?u=${user.id}` : null,
                    createdAt: new Date(user?.created_at),
                    isGuest: !!user?.member_username,
                };
            });
        } catch (error) {
            console.error("Failed to get user data:", error);
            runInAction(() => {
                this.userInfo = undefined;
            });
        }
    }

    async populateStores(targetBoard) {
        globalSettingsStore.populateUserSettings(this.#accountSettings);
        this.#watchAccountSettings();
        // Resolves the active board and loads the stores for it.
        await globalBoardStore.populate(targetBoard);
    }

    // Registered after the initial populate so the loaded settings aren't echoed back.
    #watchAccountSettings() {
        if (this.#watchingAccountSettings) return;
        this.#watchingAccountSettings = true;
        reaction(
            () => JSON.stringify(globalSettingsStore.userValues),
            () =>
                debounce(
                    this.#saveTimers,
                    "settings",
                    () => this.saveAccountSettings(globalSettingsStore.userValues),
                    300,
                ),
        );
    }

    async saveAccountSettings(settings) {
        try {
            const res = await fetch("/auth/settings", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ settings }),
            });
            if (!res.ok) throw new Error(`status ${res.status}`);
        } catch (err) {
            toastError("Failed to save settings.", err);
        }
    }

    login(provider, board) {
        const query = board ? `?board=${encodeURIComponent(board)}` : "";
        window.open(`/auth/${provider}${query}`, "_self");
    }
    logout() {
        window.open("/auth/logout", "_self");
    }

    async postAuth(path, body) {
        try {
            const res = await fetch(`/auth/email/${path}`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                return {
                    ok: false,
                    error: data?.error || "Something went wrong.",
                    code: data?.code,
                };
            }
            return { ok: true, ...data };
        } catch {
            return { ok: false, error: "Could not reach the server." };
        }
    }

    async checkEmailExists(email) {
        return this.postAuth("exists", { email });
    }

    async signupWithEmail(email, password, targetBoard) {
        const result = await this.postAuth("signup", { email, password });
        if (result.ok && !result.confirmationRequired) {
            await this.getUser();
            await this.populateStores(targetBoard);
        }
        return result;
    }

    async loginWithEmail(email, password, targetBoard) {
        const result = await this.postAuth("login", { email, password });
        if (result.ok) {
            await this.getUser();
            await this.populateStores(targetBoard);
        }
        return result;
    }

    async loginAsGuest(username, password, board) {
        try {
            throw "Deprecated - Guest can only login using a guest link.";
            // const res = await fetch("/auth/guest/login", {
            //     method: "POST",
            //     credentials: "include",
            //     headers: { "Content-Type": "application/json" },
            //     body: JSON.stringify({ username, password, board }),
            // });
            // const data = await res.json().catch(() => ({}));
            // if (!res.ok) return { ok: false, error: data?.error || "Something went wrong." };
            // await this.getUser();
            // await this.populateStores();
            // return { ok: true, ...data };
        } catch (error) {
            return { ok: false, error: `Could not reach the server. ${error}` };
        }
    }

    // Returns { ok, board: { name }, guest: { id, displayName, avatarURL } } without signing in.
    async getGuestLinkInfo(board, token) {
        try {
            const res = await fetch("/auth/guest/link/info", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ board, token }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return { ok: false, error: data?.error || "Something went wrong." };
            return { ok: true, board: data.board, guest: data.guest };
        } catch {
            return { ok: false, error: "Could not reach the server." };
        }
    }

    // The caller reloads the page, no store refresh needed.
    async loginWithGuestLink(board, token) {
        try {
            const res = await fetch("/auth/guest/link", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ board, token }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return { ok: false, error: data?.error || "Something went wrong." };
            return { ok: true };
        } catch {
            return { ok: false, error: "Could not reach the server." };
        }
    }

    async sendMagicLink(email) {
        return this.postAuth("magic-link", { email });
    }

    async resendConfirmation(email) {
        return this.postAuth("resend", { email });
    }

    async verifyEmailToken(tokenHash, type) {
        const result = await this.postAuth("verify", { token_hash: tokenHash, type });
        if (result.ok) {
            await this.getUser();
            await this.populateStores();
        }
        return result;
    }

    async requestPasswordReset(email) {
        return this.postAuth("forgot-password", { email });
    }

    // tokenHash is null when retrying after a rejected password but the backend remembers the link.
    async resetPassword(tokenHash, password, email) {
        const result = await this.postAuth("reset-password", {
            token_hash: tokenHash,
            password,
            email,
        });
        if (result.ok) {
            await this.getUser();
            await this.populateStores();
        }
        return result;
    }

    async completeMagicLinkSession(accessToken) {
        const result = await this.postAuth("session", { access_token: accessToken });
        if (result.ok) {
            await this.getUser();
            await this.populateStores();
        }
        return result;
    }
}

export const userStore = new UserStore();
const UserStoreContext = createContext(userStore);
export const useUserStore = () => useContext(UserStoreContext);
