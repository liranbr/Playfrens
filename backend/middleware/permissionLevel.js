import { Response } from "../response.js";

/**
 * @import { ExpressRequest, ExpressResponse, ExpressNext} from "#shared/types.js"
 * @import { requireBoardAccess } from "./requireBoardAccess.js"
 */

/**
 * @todo @SamiSha99 Moved from {@link requireBoardAccess} for consistency,
 * I've added other Permission Layers
 * but we still have to decide how all of these work y
 */

/**
 * Level that checks if the account is "Owenr" of this board.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressResponse | void>}
 */
function Owner(req, res, next) {
    if (!req.isBoardOwner)
        return Response.send(res, Response.HttpStatus.FORBIDDEN, {
            error: "Only the board owner can do this.",
        });
    next();
}

/**
 * Level that checks if the account is "User" or above of this board.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressResponse | void>}
 */
function User(_req, res, _next) {
    return Response.send(res, Response.HttpStatus.NOT_IMPLEMENTED, {
        error: "User check not implemented.",
    });
}

/**
 * Layer level that checks if the account is "Guest" or above of this board.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressResponse | void>}
 */
function Guest(_req, res, _next) {
    return Response.send(res, Response.HttpStatus.NOT_IMPLEMENTED, {
        error: "Guest check not implemented.",
    });
}

/**
 * Verify the permission level required for this request, for now, only Owner level.
 * Don't use this middleware on routes anyone is allowed to use.
 */
export const permissionLevel = { Owner, User, Guest };

