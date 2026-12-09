import { Response } from "../response.js";
/** @import {ExpressRequest, ExpressResponse, ExpressNext} from "#shared/types.js" */

/**
 * Middleware that guards a route (or router) behind login.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressResponse | void>}
 */
export function requireAuth(req, res, next) {
    if (!req.isAuthenticated()) {
        return Response.sendUnauthenticated(res);
    }
    next();
}

