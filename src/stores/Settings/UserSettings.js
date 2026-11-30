/** @typedef {import("../SettingsStore.js").SettingObject} SettingObject */

/** @typedef {import("#shared/accountSettings.js").ACCOUNT_SETTINGS_KEYS} ACCOUNT_SETTINGS_KEYS */
/** Saved per account. Keys must match {@link ACCOUNT_SETTINGS_KEYS} */
class UserSettings {
    /** @type {SettingObject} */
    tagHoverGameHighlight = {
        default: "darken",
        title: "Tag Hover Highlight",
        description: "When hovering on a sidebar tag, highlight games that do or don't contain it",
        settingType: "dropdown",
        options: {
            darken: "Darken games without",
            highlight: "Highlight games with",
            none: "None",
        },
    };

    /** @type {SettingObject} */
    tagGameCounterDisplay = {
        default: "countFiltered",
        title: "Game-count Badge",
        description: "In the sidebar, each tag shows a counter of how many games contain it",
        settingType: "dropdown",
        options: {
            countFiltered: "Count in filtered games",
            countTotal: "Count in all games",
            none: "None",
        },
    };

    /** @type {SettingObject} */
    friendIconDisplay = {
        default: "hideMissing",
        title: "Friend Icons",
        description: "Show friend avatars in the Friends sidebar and a game's tag list",
        settingType: "dropdown",
        options: {
            hideMissing: "Hide Missing",
            showAll: "Show All",
            hide: "None",
        },
    };

    /** @type {SettingObject} */
    gamesGridCardWidth = {
        default: 210,
        title: "Game Card Size",
        description: "Width of game cards in the grid, more or fewer fit per row automatically",
        settingType: "slider",
        range: { min: 140, max: 320, step: 10 },
        unit: "px",
    };

    /** @type {SettingObject} */
    toggleCompactGameGrid = {
        default: false,
        title: "Compact Grid Spacing",
        description: "Make the games grid's padding and gaps smaller",
        settingType: "toggle",
    };

    /** @type {SettingObject} */
    toggleHideGameStoreButtons = {
        default: false,
        title: "Obscure Steam Game Actions",
        description:
            "In a Game Page, only show the Steam 'Play' and 'Store Page' buttons when hovering on the cover",
        settingType: "toggle",
    };

    hideExplicitContent = {
        default: true,
        title: "Blur explicit content",
        description: "Make games that are marked as Adult content blurred until interacted with",
        settingType: "toggle",
    };

    /** @type {SettingObject} */
    fontSize = {
        default: 100,
        title: "Font Size",
        description: "Scales text and spacing across the whole app",
        settingType: "slider",
        range: { min: 75, max: 125, step: 5 },
        unit: "%", // in % of the browser default
    };

    /** @type {SettingObject} */
    reduceMotion = {
        default: "system",
        title: "Reduced Motion",
        description: "Turns off animations and transitions",
        settingType: "dropdown",
        options: {
            system: "Match System",
            on: "On",
            off: "Off",
        },
    };
}

export { UserSettings };
