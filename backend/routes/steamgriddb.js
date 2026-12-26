import "../env.js";
import { Router } from "express";
import SGDB from "steamgriddb";
import { Response } from "../response.js";
import { strToBool } from "../utils.js";
import { requireAuth } from "../middleware/requireAuth.js";

/** @import { ExpressRequest, ExpressResponse } from "#shared/types.js" */

const client = new SGDB(process.env.STEAMGRIDDB_API_KEY);

/**
 * Using {sgdbID, animatedOnly, nsfw} params, returns sgdb grids{url, thumb, nsfw}
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function getGrids(req, res) {
    const { sgdbID, nsfw = "false", animatedOnly = "false" } = req.query;
    const { NOT_FOUND, OK } = Response.HttpStatus;

    const gridOptions = {
        id: sgdbID,
        dimensions: ["600x900"],
        type: "game",
        types: strToBool(animatedOnly) ? ["animated"] : [],
        nsfw: nsfw,
    };
    let grids;
    try {
        grids = await client.getGrids(gridOptions);
    } catch {
        grids = [];
    }
    if (!grids.length)
        return Response.sendMessage(res, NOT_FOUND, `No grids were found for this game.`);
    const result = grids.map((grid) => ({ url: grid.url, thumb: grid.thumb, nsfw: !!grid.nsfw }));

    return Response.send(res, OK, result);
}

/**
 * From a storeType and storeID, returns SGDBGame.
 *
 * Falls back to a title search if SGDB hasn't linked this storeID to a game yet (common for newly released games).
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function getGameFromStore(req, res) {
    const { storeType, storeID, title } = req.query;
    const { NOT_FOUND, OK } = Response.HttpStatus;

    let game;
    try {
        game = await client.getGame({ type: storeType, id: storeID });
    } catch {
        game = null;
    }

    if (!game && title) {
        try {
            const results = await client.searchGame(title);
            game = results[0] ?? null;
        } catch {
            game = null;
        }
    }

    if (!game)
        return Response.send(
            res,
            NOT_FOUND,
            `No SGDB game was found for the ${storeType} game with ID ${storeID}`,
        );

    return Response.send(res, OK, game);
}

/**
 * Given a title, this searches for it on sgdb, returns SGDBGame[] results
 * @param {ExpressRequest} req
 * @param {ExpressResponse} res
 * @returns {Promise<ExpressResponse>}
 */
async function searchTitle(req, res) {
    const { query } = req.query;
    const { NOT_FOUND, OK } = Response.HttpStatus;

    const games = await client.searchGame(query);
    if (games.length === 0)
        return Response.sendMessage(res, NOT_FOUND, `No games were found with the query: ${query}`);
    return Response.send(res, OK, games);
}

const router = Router();
router.use(requireAuth);
router.get("/getGrids", getGrids);
router.get("/getGameFromStore", getGameFromStore);
router.get("/searchTitle", searchTitle);

export default router;

