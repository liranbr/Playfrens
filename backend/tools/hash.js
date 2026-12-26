import fs from "node:fs";
import setupWasm from "argon2id/lib/setup.js";
import { randomBytes, timingSafeEqual } from "node:crypto";

// Must be loaded first to be used
const argon2id = await setupWasm(
    (importObject) =>
        WebAssembly.instantiate(
            fs.readFileSync("node_modules/argon2id/dist/simd.wasm"),
            importObject,
        ),
    (importObject) =>
        WebAssembly.instantiate(
            fs.readFileSync("node_modules/argon2id/dist/no-simd.wasm"),
            importObject,
        ),
);

const argon2Options = {
    parallelism: 4,
    passes: 4,
    memorySize: 2 ** 16,
    tagLength: 32,
};

/**
 * Hashes a secret.
 * @param {Uint8Array<ArrayBufferLike>} salt A salt value to apply on the secret.
 * @returns {string} The hash of the secret.
 */
const hash = (secret, salt = randomBytes(16)) => {
    const digest = argon2id({ ...argon2Options, salt, password: new TextEncoder().encode(secret) });
    return `${salt.toString("base64")}:${Buffer.from(digest).toString("base64")}`;
};

/**
 * Verify the incoming secret matches an already hashed content value.
 * The hashed is then compared to the store one.
 * @returns {boolean} True if matches the stored one.
 */
const verify = (secret, stored) => {
    const salt = Buffer.from(stored.split(":")[0], "base64");
    return timingSafeEqual(Buffer.from(hash(secret, salt)), Buffer.from(stored));
};

export const argon2 = {
    hash,
    verify,
};
