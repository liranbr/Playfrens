// Express
/**
 * @typedef {import('express').Request} ExpressRequest
 * @typedef {import('express').Response} ExpressResponse
 * @typedef {import('express').NextFunction} ExpressNext
 * @typedef {Express.User} ExpressUser
 */

// Supabase
/**
 * @typedef {import('@supabase/supabase-js').User} SupabaseUser
 */
/** @typedef {"steam" | "google" | "discord" } AuthenticationProvider */
/** @typedef {"owner" | "member" | "guest"} BoardRole */

/**
 * @typedef {Object} FriendTag
 * @property {"friend"} type
 * @property {string} id
 * @property {string} name
 * @property {string} [steamID]
 * @property {string} [iconURL]
 * @property {string[]} [linkedAccountIds]
 */

/**
 * @typedef {Object} Board
 * @property {string} id
 * @property {string} short_id
 * @property {string} name
 */

/**
 * @typedef {Object} Guest
 * @property {string} id
 * @property {string} display_name
 * @property {string | null} avatar_url
 */

/**
 * @typedef {Object} GuestLinkInfo
 * @property {string} boardName
 * @property {string} [avatarURL]
 * @property {BoardRole[]} permissions
 */

/**
 * The fields we read from a Steam `IStoreBrowseService/GetItems` store item.
 * @typedef {Object} SteamStoreItem
 * @property {number} appid
 * @property {boolean} visible
 * @property {boolean} [is_coming_soon]
 * @property {{ supported_player_categoryids?: number[] }} [categories]
 * @property {{ library_capsule?: string, library_capsule_2x?: string }} [assets]
 */

export {};
