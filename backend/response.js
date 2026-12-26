import { ErrorCode, HttpStatus } from "#shared/http.js";

/** @import { ExpressResponse } from "#shared/types.js"  */

/**
 * Helpers that simplify sending Express responses.
 */
export class Response {
    static ErrorCode = ErrorCode;
    static HttpStatus = HttpStatus;

    /**
     * Respond with a JSON object.
     * @param {ExpressResponse} res Express response
     * @param {number} status HTTP response status code
     * @param {object} [payload] Object to respond with
     * @returns {ExpressResponse}
     */
    static send = (res, status, payload = {}) => {
        return res.status(status).json(payload);
    };
    /**
     * Respond with a string.
     * @param {ExpressResponse} res Express response
     * @param {number} status HTTP response status code
     * @param {string} message Message to send
     * @returns {ExpressResponse}
     */
    static sendMessage = (res, status, message) => {
        return res.status(status).send(message);
    };

    /**
     * Standard 401 response for any `!req.isAuthenticated()` check.
     * @param {ExpressResponse} res - Express response
     */
    static sendUnauthenticated = (res) => {
        return res
            .status(Response.HttpStatus.UNAUTHORIZED)
            .json({ error: "Not logged in", code: Response.ErrorCode.NOT_AUTHENTICATED });
    };
}
