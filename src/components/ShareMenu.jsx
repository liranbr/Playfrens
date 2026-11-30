import { observer } from "mobx-react-lite";
import { MdShare } from "react-icons/md";
import { storeTypes, tagTypeStrings } from "@/models";
import {
    Dialogs,
    globalBoardStore,
    globalDataStore,
    globalDialogStore,
    globalFilterStore,
} from "@/stores";
import { Dropdown, IconButton } from "@/components";
import { toastError, toastSuccess } from "@/Utils";

export const ShareMenu = observer(() => {
    const handleShareBoardLink = () => {
        globalDialogStore.open(Dialogs.ShareBoardViewingLink);
    };

    return (
        <Dropdown
            trigger={<IconButton icon={<MdShare />} onClick={handleShareStateAsText} />}
            tooltip="Share Board"
        >
            <Dropdown.Item onClick={handleShareBoardLink}>Share Board link</Dropdown.Item>
            <Dropdown.Item onClick={() => handleShareStateAsText(true)}>
                Share current state as text
            </Dropdown.Item>
            <Dropdown.Item onClick={() => handleShareStateAsText(false)}>
                Share current state as text (no links)
            </Dropdown.Item>
        </Dropdown>
    );
});

const handleShareStateAsText = async (withLinks) => {
    const { activeBoard } = globalBoardStore;
    const boardOwnerName = activeBoard?.owner?.displayName;
    const Playfrens = withLinks ? "[Playfrens](<https://playfrens.com/>)" : "Playfrens";
    try {
        const text = [
            `## ${boardOwnerName}'s ${Playfrens} Board`,
            makeFiltersText(),
            makeGamesText(withLinks),
        ].join("  \n");
        await navigator.clipboard.writeText(text);
        toastSuccess("Copied to clipboard!", "", { silent: true });
    } catch (err) {
        const errMsg = "Failed to copy text: " + err;
        console.error(errMsg);
        toastError(errMsg);
    }
};

const makeFiltersText = () => {
    const { search, selectedTagIDs, excludedTagIDs, areFiltersActive } = globalFilterStore;
    if (!areFiltersActive) return "**No filters active**";
    const currentFilters = [];
    if (search) currentFilters.push("**Search:** " + search);
    const tagFiltersLine = (tagSets, filterText) => {
        if (Object.values(tagSets).some((set) => set.size > 0)) {
            const selectedTagsText = [];
            for (const tagType in tagSets) {
                if (tagSets[tagType].size > 0) {
                    const tagPlural = tagTypeStrings[tagType].plural;
                    const tagNames = Array.from(tagSets[tagType]).map(
                        (id) => globalDataStore.getTagByID(id, tagType).name,
                    );
                    selectedTagsText.push(`* ${tagPlural}: **${tagNames.join(", ")}**`);
                }
            }
            currentFilters.push(filterText, ...selectedTagsText);
        }
    };
    tagFiltersLine(selectedTagIDs, "**Selected Tags:**");
    tagFiltersLine(excludedTagIDs, "~~Excluded Tags:~~");

    return currentFilters.join("  \n");
};

const makeGamesText = (withLinks) => {
    const { filteredGames } = globalFilterStore;
    const currentGames = [`### ${filteredGames.length} Games`];
    filteredGames.forEach((game) => {
        // If it's a steam game, format the title as a link to its store page
        if (withLinks && !!game.storeID && game.storeType === storeTypes.steam) {
            const steamLink = "https://s.team/a/" + game.storeID; // using official s.team shortener to fit more games in one message
            currentGames.push("* [" + game.title + "](<" + steamLink + ">)");
        } else currentGames.push("* " + game.title);
    });

    return currentGames.join("  \n");
};
