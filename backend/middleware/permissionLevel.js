import { Response } from "../response.js";

/**
 * @import { ExpressRequest, ExpressResponse, ExpressNext} from "#shared/types.js"
 * @import { requireBoardAccess } from "./requireBoardAccess.js"
 */

/**
 * Board Ranks for each account type, from low to high access.
 */
const BOARD_RANK = {
    guest: 1,
    user: 2,
    owner: 3,
};

/**
 * Check if the requester has the minimum rank, set by {@link requireBoardAccess} as `req.boardRole`.
 * @param { "owner" | "user" | "guest" } minRole
 * @returns {(req: ExpressRequest, res: ExpressResponse, next: ExpressNext) => ExpressResponse | void}
 */
export function atLeast(minRole) {
    return (req, res, next) => {
        if ((BOARD_RANK[req.boardRole] ?? 0) < BOARD_RANK[minRole]) {
            return Response.send(res, Response.HttpStatus.FORBIDDEN, {
                error: "You don't have permission to do this on this board.",
            });
        }
        next();
    };
}

/**
 * Verify the permission level required for this request, each level lets the ones above it through.
 * Don't use this middleware on routes anyone is allowed to use.
 */
export const permissionLevel = {
    Owner: atLeast("owner"),
    User: atLeast("user"),
    Guest: atLeast("guest"),
};
