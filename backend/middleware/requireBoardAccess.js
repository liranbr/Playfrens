import { Response } from "../response.js";
import { supabase } from "../supabaseClient.js";

/** @import { ExpressRequest, ExpressResponse, ExpressNext, ExpressUser } from "#shared/types.js" */

/**
 * The account's role on this board, or `null` if it has no access. Guests only count on their home board.
 * @param {ExpressUser} account
 * @param {Record<string, any>} board
 * @returns {"owner" | "user" | "guest" | null}
 */
export function getBoardRole(account, board) {
    console.log(account);
    if (board.owner_id === account.id) return "owner";
    if (!(board.members_id ?? []).includes(account.id)) return null;
    if (account.accountType === "guest") {
        return account.home_board_id === board.id ? "guest" : null;
    }
    return "user";
}

/**
 * Make sure this person can do such request on the board or even access it to begin with.
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @param {ExpressNext} next
 * @returns {Promise<ExpressResponse | void>}
 */
export async function requireBoardAccess(req, res, next) {
    const { BAD_REQUEST, FORBIDDEN, INTERNAL_SERVER_ERROR, NOT_FOUND } = Response.HttpStatus;

    const { boardId } = req.params;
    if (!boardId) return Response.send(res, BAD_REQUEST, { error: "Missing board id" });

    const { data: board, error } = await supabase
        .from("boards")
        .select("*")
        .eq("id", boardId)
        .single();

    if (error) {
        if (error.code === "PGRST116")
            return Response.send(res, NOT_FOUND, { error: "Board not found" });

        console.error("Error loading board for access check:", error);
        return Response.send(res, INTERNAL_SERVER_ERROR, { error: error.message });
    }

    const role = getBoardRole(req.user, board);
    if (!role)
        return Response.send(res, FORBIDDEN, { error: "You do not have access to this board" });

    req.board = board;
    req.boardRole = role;
    next();
}
