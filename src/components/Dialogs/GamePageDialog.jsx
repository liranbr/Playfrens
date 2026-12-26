import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { MdAdd, MdClose, MdDeleteOutline, MdEdit, MdMoreVert, MdRemove } from "react-icons/md";
import { CgRename } from "react-icons/cg";

import {
    Button,
    CenterAndEdgesRow,
    Dropdown,
    FriendAvatar,
    IconButton,
    Input,
    ReminderCard,
    SimpleTooltip,
} from "@/components";
import {
    Dialogs,
    globalDialogStore,
    updateTagBothGameCounters,
    useBoardStore,
    useDataStore,
    useFilterStore,
    useSettingsStore,
    useUserStore,
} from "@/stores";
import { ReminderObject, tagTypes, tagTypeStrings } from "@/models";
import { DialogBase } from "./DialogRoot.jsx";
import { STRING_LIMITS } from "#shared/boardLimits.js";

import "@/components/TagButtonGroup.css";
import "@/components/TagButton.css";
import "./GamePageDialog.css";
import { GameCoverDisplay } from "@/components/GameCoverDisplay.jsx";

const AddTagButton = ({ tagType, party }) => {
    const dataStore = useDataStore();
    const { userInfo } = useUserStore();
    const { isOwner } = useBoardStore();
    const allTagsOfType = [...dataStore.allTags[tagType].values()].filter((t) =>
        t.canTagGamesBy({ accountId: userInfo?.id, isOwner }),
    );
    const tagsPartyDoesntHave = allTagsOfType.filter((t) => !party.hasTag(t));
    const [openDropdown, setOpenDropdown] = useState(false);
    const typeStrings = tagTypeStrings[tagType];

    // Guests only get their own friend tag here, and no button once there's nothing to add
    if (!isOwner && tagsPartyDoesntHave.length === 0) return <div />;

    if (tagsPartyDoesntHave.length !== 0)
        return (
            <Dropdown
                trigger={<IconButton icon={<MdAdd />} activate={openDropdown} />}
                onOpenChange={setOpenDropdown}
            >
                {tagsPartyDoesntHave.map((t) => (
                    <Dropdown.Item
                        key={t.id}
                        onClick={() => {
                            party.addTag(t);
                            updateTagBothGameCounters(t);
                        }}
                    >
                        <span className="item-label">{t.name}</span>{" "}
                        {/* Dropdown items need a text wrapper (span) to prevent overflow */}
                    </Dropdown.Item>
                ))}
            </Dropdown>
        );
    else {
        const issueMessage =
            allTagsOfType.length === 0
                ? `No ${typeStrings.plural} added yet`
                : `Game already has all ${typeStrings.plural}`;
        if (openDropdown) setOpenDropdown(false);
        return (
            <SimpleTooltip delayDuration={300} message={issueMessage}>
                <IconButton icon={<MdAdd />} disabled />
            </SimpleTooltip>
        );
    }
};

const GPTagButton = observer(({ party, tag }) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const { userInfo } = useUserStore();
    const { isOwner, isReadOnly } = useBoardStore();
    // Only the owner removes tags from games, guests can only remove their own friend tag
    const canManage = !isReadOnly && tag.canTagGamesBy({ accountId: userInfo?.id, isOwner });
    const isOwn = !!userInfo?.isGuest && !!tag.linkedAccountIds?.includes(userInfo.id);
    const handleRemove = () => {
        party.removeTag(tag);
        updateTagBothGameCounters(tag);
    };
    const handleClick = () => canManage && setDropdownOpen(true);

    return (
        <div
            className={"tag-button-container" + (dropdownOpen ? " dd-open" : "")}
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
                    e.preventDefault();
                    handleClick();
                }
            }}
            onContextMenu={(e) => {
                e.preventDefault(); // don't open right-click context menu
                if (canManage) setDropdownOpen(true); // open button's dropdown instead
            }}
        >
            <span role="button" className="tag-button" draggable="true">
                <span className="tag-name-wrapper">
                    {tag.type === tagTypes.friend && <FriendAvatar iconURL={tag.iconURL} />}
                    <span className="tag-name">
                        {tag.name}
                        {isOwn && " (You)"}
                    </span>
                </span>
            </span>

            {canManage && (
                <Dropdown
                    trigger={<IconButton icon={<MdMoreVert />} />}
                    open={dropdownOpen}
                    onOpenChange={setDropdownOpen}
                >
                    <Dropdown.Item data-danger onClick={handleRemove}>
                        <MdRemove /> Remove
                    </Dropdown.Item>
                </Dropdown>
            )}
        </div>
    );
});

const GPTagButtonGroup = observer(({ party, tagType }) => {
    const dataStore = useDataStore();
    const { isReadOnly } = useBoardStore();
    const title = tagTypeStrings[tagType].plural.toUpperCase();
    // Instead of sorting the tags inside every GameObject according to current sort-by settings (inefficient and awkward),
    // we'll just display a game's tags in its GamePage as they are ordered in the (auto sorted) DataStore
    const tags = [...party.tagIDs[tagType]]
        .sort((id1, id2) => {
            const order = [...dataStore.allTags[tagType].keys()];
            return order.indexOf(id1) - order.indexOf(id2);
        })
        .map((id) => dataStore.getTagByID(id, tagType))
        // A party can end up with a tag ID that no longer resolves to a real tag,
        // drop it instead of crashing on tag.id below.
        .filter(Boolean);
    return (
        <div className="tag-button-group">
            <CenterAndEdgesRow className="ui-card-header">
                <div />
                <h4>{title}</h4>
                {isReadOnly ? <div /> : <AddTagButton tagType={tagType} party={party} />}
            </CenterAndEdgesRow>
            <div className="tag-button-list">
                {tags.map((tag) => (
                    <GPTagButton key={tag.id} party={party} tag={tag} />
                ))}
            </div>
        </div>
    );
});

function GameOptionsButton({ game, party, setPartyID, renamePartyRef }) {
    const dataStore = useDataStore();
    const [dropdownOpen, setDropdownOpen] = useState(false);

    const handleDeleteGroup = () => {
        globalDialogStore.open(Dialogs.DeleteWarning, {
            itemName: party.name,
            deleteFunction: () => {
                game.deleteParty(party.id);
                setPartyID(game.parties[0].id);
            },
        });
    };

    const handleDeleteGame = () => {
        globalDialogStore.open(Dialogs.DeleteWarning, {
            itemName: game.title,
            deleteFunction: () => {
                dataStore.deleteGame(game);
                globalDialogStore.closeMultiple(2);
            },
        });
    };

    return (
        <Dropdown
            trigger={<IconButton icon={<MdMoreVert />} activate={dropdownOpen} />}
            onOpenChange={setDropdownOpen}
        >
            <Dropdown.Item onClick={() => game.createParty()}>
                <MdAdd /> Add Group
            </Dropdown.Item>

            {game.parties.length > 1 && (
                <>
                    <Dropdown.Item onClick={() => renamePartyRef.current?.(party)}>
                        <CgRename /> Rename Group
                    </Dropdown.Item>
                    <Dropdown.Item data-danger onClick={handleDeleteGroup}>
                        <MdDeleteOutline /> Delete Group
                    </Dropdown.Item>
                </>
            )}
            <Dropdown.Separator />

            <Dropdown.Item
                onClick={() => {
                    globalDialogStore.open(Dialogs.EditGame, { game });
                }}
            >
                <MdEdit /> Edit Game
            </Dropdown.Item>

            <Dropdown.Item data-danger onClick={handleDeleteGame}>
                <MdDeleteOutline /> Delete Game
            </Dropdown.Item>
        </Dropdown>
    );
}

const AddReminderPopover = ({ game, party }) => {
    const [open, setOpen] = useState(false);
    const [date, setDate] = useState(null);
    const [message, setMessage] = useState("");
    const dataStore = useDataStore();

    const handleDateChange = (e) => {
        const newDate = e.target.value ? new Date(e.target.value) : null;
        setDate(newDate);
    };

    const handleSave = () => {
        const added = dataStore.addReminder(
            new ReminderObject({
                date: date,
                message: message,
                gameID: game.id,
                partyID: party.id,
            }),
        );
        if (added) setOpen(false);
    };

    return (
        <Popover.Root
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                setDate(null);
                setMessage("");
            }}
        >
            <Popover.Trigger asChild>
                <IconButton icon={<MdAdd />} />
            </Popover.Trigger>
            <Popover.Portal container={document.getElementById("reminders-container")}>
                <Popover.Content align="center" className="rx-popover reminder-editor">
                    <Popover.Close asChild>
                        <IconButton className="popover-close" icon={<MdClose />} />
                    </Popover.Close>
                    <h3>Add Reminder</h3>
                    <input
                        className="date-input"
                        type="date"
                        value={date ? date.toISOString().split("T")[0] : ""}
                        onChange={handleDateChange}
                        autoFocus
                    />
                    <Input
                        textarea
                        className="reminder-textarea"
                        value={message}
                        placeholder="Message"
                        onChange={(e) => setMessage(e.target.value)}
                        maxLength={1000}
                    />
                    <Button variant="primary" disabled={!date || !message} onClick={handleSave}>
                        Save
                    </Button>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
};

const PartyTabs = ({ game, partyID, setPartyID, renamePartyRef, readOnly }) => {
    const filterStore = useFilterStore();
    const tabClassName = (party) => (filterStore.doesPartyPassFilters(party) ? "" : "filtered-out");

    const [tempName, setTempName] = useState("");
    const [renamingID, setRenamingID] = useState("");
    renamePartyRef.current = (party) => {
        setTempName(party.name);
        setRenamingID(party.id);
    };
    const handleRename = () => {
        const renamedParty = game.getParty(renamingID);
        if (renamedParty.name !== tempName) {
            renamedParty.setName(tempName);
        }
        setRenamingID("");
    };
    const renameRef = useRef(null);
    useEffect(() => {
        renameRef.current?.select();
    }, [renamingID]); // selects the name of the renamed party upon rename start

    if (game.parties.length <= 1) return null;

    return (
        <ToggleGroup.Root
            type="single"
            className="rx-toggle-group party-tabs"
            value={partyID}
            onValueChange={(value) => {
                if (value) setPartyID(value); // to avoid empty values
            }}
        >
            {game.parties.map((party) => (
                <ToggleGroup.Item
                    key={party.id}
                    value={party.id}
                    className={tabClassName(party)}
                    onDoubleClick={() => {
                        if (!readOnly) renamePartyRef.current?.(party);
                    }}
                >
                    {renamingID === party.id ? (
                        <input
                            ref={renameRef}
                            autoFocus
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            onBlur={handleRename}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") handleRename();
                            }}
                            maxLength={STRING_LIMITS.PARTY_NAME}
                        />
                    ) : (
                        <span>{party.name}</span>
                    )}
                </ToggleGroup.Item>
            ))}
        </ToggleGroup.Root>
    );
};

export const GamePageDialog = observer(({ open, closeDialog, game, openOnPartyID }) => {
    const filterStore = useFilterStore();
    const settingsStore = useSettingsStore();
    const storeGameButtonsClassname = settingsStore.user.toggleHideGameStoreButtons.value
        ? " hide-unless-hover"
        : "";
    const firstPartyIDThatPassesFilters = () => {
        return (
            game.parties.find((party) => filterStore.doesPartyPassFilters(party))?.id ??
            game.parties[0].id
        );
    };
    const [partyID, setPartyID] = useState(openOnPartyID ?? firstPartyIDThatPassesFilters());
    const party = game.getParty(partyID);
    const renamePartyRef = useRef(null);
    const { isOwner, isReadOnly } = useBoardStore();

    const canEditGame = !isReadOnly && isOwner;

    const dataStore = useDataStore();
    const partyReminders = party
        ? dataStore.sortedReminders.filter(
            (reminder) => reminder.gameID === game.id && reminder.partyID === party.id,
        )
        : [];

    // Party (or game) may get deleted remotely while open, close instead of crashing.
    useEffect(() => {
        if (!party) closeDialog();
    }, [party, closeDialog]);
    if (!party) return null;

    return (
        <DialogBase
            open={open}
            onOpenChange={closeDialog}
            contentProps={{
                // Focuses the dialog content instead of the first interactable element
                onOpenAutoFocus: (e) => {
                    e.preventDefault();
                    e.target.focus();
                },
                className: "rx-dialog game-page-dialog",
                onClick: (e) => {
                    if (e.target === e.currentTarget) closeDialog(); // if clicking inside the (invisible background) dialog, but not inside a child, then close it
                },
            }}
        >
            <VisuallyHidden>
                <Dialog.Description>{"Game Page of " + game.title}</Dialog.Description>
            </VisuallyHidden>
            <div className="gp-cover-art">
                {/* Thumbnail, Full Cover, and Buttons are all absolutely positioned, stacked on each other */}
                <GameCoverDisplay src={game.coverThumbURL} skeleton={true} />
                <GameCoverDisplay src={game.coverImageURL} skeleton={false} spinner={true} />
                {game.storeID && (
                    <div className={"store-game-buttons-area" + storeGameButtonsClassname}>
                        <div className="store-game-buttons">
                            <a
                                draggable={false}
                                className="btn-store-page"
                                href={"https://store.steampowered.com/app/" + game.storeID + "/"}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Store Page
                            </a>
                            <a
                                draggable={false}
                                className="btn-play"
                                href={"steam://rungameid/" + game.storeID}
                            >
                                Play
                            </a>
                        </div>
                    </div>
                )}
            </div>

            <div className="gp-container">
                <div className="gp-header">
                    <CenterAndEdgesRow>
                        {!canEditGame ? (
                            <div />
                        ) : (
                            <GameOptionsButton
                                game={game}
                                party={party}
                                setPartyID={setPartyID}
                                renamePartyRef={renamePartyRef}
                            />
                        )}
                        <Dialog.Title autoFocus className="gp-title">
                            {game.title}
                        </Dialog.Title>
                        <IconButton icon={<MdClose />} onClick={closeDialog} />
                    </CenterAndEdgesRow>
                    <PartyTabs
                        game={game}
                        partyID={partyID}
                        setPartyID={setPartyID}
                        renamePartyRef={renamePartyRef}
                        readOnly={!canEditGame}
                    />
                </div>
                <div className="gp-header-shadow" />

                <div className="gp-body" key={partyID}>
                    <div className="gp-column">
                        <div className="ui-card">
                            <GPTagButtonGroup tagType={tagTypes.friend} party={party} />
                            <div className="separator" />
                            <GPTagButtonGroup tagType={tagTypes.category} party={party} />
                            <div className="separator" />
                            <GPTagButtonGroup tagType={tagTypes.status} party={party} />
                        </div>
                    </div>

                    <div className="gp-column">
                        <div className="ui-card game-note-container">
                            <CenterAndEdgesRow className="ui-card-header">
                                <div />
                                <h4>NOTE</h4>
                                <div />
                            </CenterAndEdgesRow>
                            <Input
                                textarea
                                className="game-note"
                                rows={5}
                                value={party.note}
                                onCommit={(value) => party.setNote(value)}
                                active={open}
                                maxLength={STRING_LIMITS.PARTY_NOTE}
                                readOnly={!canEditGame}
                            />
                        </div>

                        <div className="ui-card reminders-container" id="reminders-container">
                            <CenterAndEdgesRow className="ui-card-header">
                                <div />
                                <h4>REMINDERS</h4>
                                {isReadOnly ? (
                                    <div />
                                ) : (
                                    <AddReminderPopover game={game} party={party} />
                                )}
                            </CenterAndEdgesRow>

                            <div className="reminders-list">
                                {partyReminders.map((reminder) => (
                                    <ReminderCard key={reminder.id} reminder={reminder} />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </DialogBase>
    );
});

