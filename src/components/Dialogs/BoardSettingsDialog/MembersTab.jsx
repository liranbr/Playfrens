import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import * as Avatar from "@radix-ui/react-avatar";
import {
    MdAutorenew,
    MdClose,
    MdContentCopy,
    MdDelete,
    // MdLogout,
    MdMoreVert,
    MdPassword,
    MdPerson,
    MdPersonAdd,
    MdSave,
    MdVisibility,
    MdVisibilityOff,
} from "react-icons/md";
import {
    Button,
    Dropdown,
    FriendAvatar,
    IconButton,
    SearchSelect,
    SimpleTooltip,
} from "@/components";
import { tagTypes } from "@/models";
import { Dialogs, globalBoardStore, globalDialogStore, useDataStore, userStore } from "@/stores";
import {
    clearBoardGuestPassword,
    createBoardGuest,
    getBoardGuestLoginLink,
    listBoardUsers,
    removeBoardGuest,
    replaceBoardGuestLoginLink,
    setBoardGuestPassword,
    // signOutBoardGuest,
} from "@/APIUtils.js";
import { GUEST_PASSWORD_MIN_LENGTH } from "#shared/boardLimits.js";
import { copyToClipboard, toastError, toastSuccess } from "@/Utils";
import { Section } from "@/components/common/Settings/index.js";

// No password here, it isn't stored.
async function handleCopyLink(guest, boardId, activeBoard) {
    try {
        const { token } = await getBoardGuestLoginLink(boardId, guest.id);
        const text = buildGuestInvite(activeBoard, guest, token);
        await copyToClipboard(text, `Login link for ${guest.displayName} copied!`);
    } catch (err) {
        toastError(err.message);
    }
}

// The token is attached after "#" which makes it impossible for bots and so on to read this or go to the server.
// Without a token it opens the password login instead.
function buildGuestInvite(board, guest, token, password) {
    const url = `${window.location.origin}/board/${board.shortId}`;
    return [
        `Here's ${guest.displayName}'s Guest login link for the Playfrens board ${board.name}`,
        token ? `${url}#${token}` : `${url}/${encodeURIComponent(guest.username)}`,
        ...(password ? ["", `Password: ${password}`] : []),
        "_tip: Pin or Bookmark this message, or save the link as a browser bookmark._",
    ].join("\n");
}

// Lists this board's users and, if you're the owner, lets you create or remove guest logins.
export const MembersTab = observer(() => {
    const { activeBoardId: boardId, activeBoard, isOwner } = globalBoardStore;
    const cached = globalBoardStore.getCachedUsers(boardId);
    const dataStore = useDataStore();

    const [users, setUsers] = useState(cached ?? []);
    const [loading, setLoading] = useState(cached === null);
    const [creating, setCreating] = useState(false);
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [tagQuery, setTagQuery] = useState("");
    const [pickedTagId, setPickedTagId] = useState(null);
    const [latestInvite, setLatestInvite] = useState(null); // { username, displayName, password, text }
    const [editingPasswordFor, setEditingPasswordFor] = useState(null); // guest id
    const pickedTag = pickedTagId ? dataStore.allTags[tagTypes.friend].get(pickedTagId) : null;

    async function refresh() {
        setLoading(true);
        try {
            const fetched = await listBoardUsers(boardId);
            // Owner first, everyone else keeps the order the backend returned them in.
            fetched.sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0));
            setUsers(fetched);
            globalBoardStore.setCachedUsers(boardId, fetched);
        } catch (err) {
            toastError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        // Use the cache instead when switching tabs, so we don't spam the service.
        if (globalBoardStore.getCachedUsers(boardId)) return;
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when the board changes
    }, [boardId]);

    function closeCreateForm() {
        setShowCreateForm(false);
        setTagQuery("");
        setPickedTagId(null);
    }

    async function handleCreate() {
        const tagName = tagQuery.trim();
        if (creating || (!pickedTagId && !tagName)) return;
        setCreating(true);
        try {
            const result = await createBoardGuest(
                boardId,
                pickedTagId ? { tagId: pickedTagId } : { tagName },
                "",
            );
            const { username, displayName } = result.guest;
            setLatestInvite({
                username,
                displayName,
                password: result.password,
                text: buildGuestInvite(
                    activeBoard,
                    result.guest,
                    result.loginLink?.token,
                    result.password,
                ),
            });
            if (!result.loginLink) {
                toastError("Couldn't create a login link, try again from their row.");
            }
            closeCreateForm();
            await refresh();
            await globalBoardStore.refreshBoardsList();
            toastSuccess(`Created a login for ${displayName}`);
        } catch (err) {
            toastError(err.message);
        } finally {
            setCreating(false);
        }
    }

    const saveOnEnter = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            handleCreate();
        }
    };
    const CopyLinkButton = ({ user }) => {
        return (
            <SimpleTooltip message="Copy login link">
                <IconButton
                    icon={<MdContentCopy />}
                    aria-label={`Copy login link for ${user.displayName}`}
                    onClick={() => handleCopyLink(user, boardId, activeBoard)}
                />
            </SimpleTooltip>
        );
    };

    const GuestMenuButton = ({ user }) => {
        return (
            <GuestMenu
                boardId={boardId}
                activeBoard={activeBoard}
                guest={user}
                isOwner={isOwner}
                onSetPassword={() => setEditingPasswordFor(user.id)}
                onRemoved={refresh}
            />
        );
    };

    return (
        <Section
            title="Guests"
            subtitle="Guests get access to their Friend tag through a unique link. This lets friends see the board, and manage only themselves in it, without them needing to create Playfrens accounts."
        >
            {loading ? (
                <p>Loading members...</p>
            ) : (
                <div className="board-members-list">
                    {users
                        .filter((user) => user.role === "guest")
                        .map((user) => (
                            <div className="board-member-row" key={user.id}>
                                <Avatar.Root className="rx-avatar">
                                    <Avatar.Image
                                        src={user.avatarURL ?? undefined}
                                        referrerPolicy="no-referrer"
                                    />
                                    <Avatar.Fallback className="rx-avatarless" asChild>
                                        <MdPerson />
                                    </Avatar.Fallback>
                                </Avatar.Root>
                                <div className="board-member-details">
                                    <span>
                                        {user.displayName}
                                        {user.id === userStore.userInfo?.id && " (You)"}
                                    </span>
                                    <small>{`${user.role === "owner" ? "Owner" : "Guest"}${user.role === "guest" && user.password_required ? " with password." : ""}`}</small>
                                </div>
                                {user.role === "guest" && (
                                    <div className="guest-row-actions">
                                        {editingPasswordFor === user.id ? (
                                            <GuestPasswordField
                                                boardId={boardId}
                                                guest={user}
                                                onDone={async () => {
                                                    setEditingPasswordFor(null);
                                                    await refresh();
                                                }
                                                }
                                            />
                                        ) : (
                                            <>
                                                {isOwner && <CopyLinkButton user={user} />}
                                                {(isOwner ||
                                                    user.id === userStore.userInfo?.id) && (
                                                        <GuestMenuButton user={user} />
                                                    )}
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                </div>
            )}

            {isOwner && (
                <>
                    <div className="new-guest-section">
                        {showCreateForm ? (
                            <>
                                <fieldset>
                                    <label>New Guest&apos;s Friend Tag</label>
                                    <div className="guest-tag-picker-row">
                                        <SearchSelect
                                            placeholder="Search or create a friend tag..."
                                            value={tagQuery}
                                            onValueChange={(value) => {
                                                setTagQuery(value);
                                                setPickedTagId(null);
                                            }}
                                            onQuery={(query, setResults) => {
                                                const needle = query.trim().toLowerCase();
                                                const friends = [
                                                    ...dataStore.allTags[tagTypes.friend].values(),
                                                ];
                                                setResults(
                                                    friends
                                                        .filter(
                                                            (tag) => !tag.linkedAccountIds?.length,
                                                        )
                                                        .filter((tag) =>
                                                            tag.name.toLowerCase().includes(needle),
                                                        )
                                                        .map((tag) => ({
                                                            id: tag.id,
                                                            name: tag.name,
                                                            iconURL: tag.iconURL,
                                                        })),
                                                );
                                            }}
                                            renderOption={(option) => (
                                                <span className="list-item-icon-row">
                                                    <FriendAvatar
                                                        iconURL={option.iconURL}
                                                        ignoreDisplaySetting
                                                    />
                                                    {option.name}
                                                </span>
                                            )}
                                            onSelect={(option) => {
                                                setPickedTagId(option.id);
                                                setTagQuery(option.name);
                                            }}
                                            onKeyDown={saveOnEnter}
                                            autoFocus
                                        />
                                        <FriendAvatar
                                            iconURL={pickedTag?.iconURL}
                                            className="guest-tag-picker-preview"
                                            ignoreDisplaySetting
                                        />
                                    </div>
                                </fieldset>
                                <div className="new-guest-actions">
                                    <Button
                                        variant="primary"
                                        disabled={creating || (!pickedTagId && !tagQuery.trim())}
                                        onClick={handleCreate}
                                    >
                                        Create login
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        disabled={creating}
                                        onClick={closeCreateForm}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="new-guest-actions">
                                <Button variant="secondary" onClick={() => setShowCreateForm(true)}>
                                    <MdPersonAdd /> New guest
                                </Button>
                            </div>
                        )}
                    </div>

                    {latestInvite && (
                        <div className="dialog-callout">
                            <b>
                                Share this with {latestInvite.displayName}
                                {latestInvite.password && " now, the password won't be shown again"}
                                .
                            </b>
                            <div className="link-copy-row">
                                <code>{latestInvite.username}</code>
                                {latestInvite.password && <code>{latestInvite.password}</code>}
                                <Button
                                    variant="secondary"
                                    onClick={() => copyToClipboard(latestInvite.text, "Copied!")}
                                >
                                    <MdContentCopy /> Copy
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </Section>
    );
});

// Opened from the guest's menu, closes on save or cancel.
const GuestPasswordField = ({ boardId, guest, onDone }) => {
    const [revealed, setRevealed] = useState(false);
    const [password, setPassword] = useState("");
    const [saving, setSaving] = useState(false);

    async function save() {
        if (saving) return;
        if (password.length < GUEST_PASSWORD_MIN_LENGTH) {
            toastError(`Password must be at least ${GUEST_PASSWORD_MIN_LENGTH} characters.`);
            return;
        }
        setSaving(true);
        try {
            await setBoardGuestPassword(boardId, guest.id, password);
            toastSuccess(`Changed ${guest.displayName}'s password`);
            onDone();
            globalDialogStore.open(Dialogs.CopyNewGuestPassword, {
                countdownSeconds: 5,
                newPassword: password,
            });
        } catch (err) {
            toastError(err.message);
            setSaving(false);
        }
    }

    const onKeyDown = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            save();
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation(); // don't close the dialog
            onDone();
        }
    };

    return (
        <div className="guest-password-field">
            <div className="guest-password-input">
                <input
                    autoFocus
                    type={revealed ? "text" : "password"}
                    value={password}
                    placeholder="New password"
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={onKeyDown}
                    autoComplete="new-password"
                    aria-label={`New password for ${guest.displayName}`}
                />
                <SimpleTooltip message={revealed ? "Hide" : "Reveal"}>
                    <IconButton
                        className="guest-password-reveal"
                        icon={revealed ? <MdVisibilityOff /> : <MdVisibility />}
                        aria-label={revealed ? "Hide password" : "Reveal password"}
                        onClick={() => setRevealed(!revealed)}
                    />
                </SimpleTooltip>
            </div>
            <div className="guest-password-actions">
                <SimpleTooltip message="Save">
                    <IconButton
                        icon={<MdSave />}
                        aria-label="Save password"
                        disabled={saving}
                        onClick={save}
                    />
                </SimpleTooltip>
                <SimpleTooltip message="Cancel">
                    <IconButton
                        icon={<MdClose />}
                        aria-label="Cancel"
                        disabled={saving}
                        onClick={onDone}
                    />
                </SimpleTooltip>
            </div>
        </div>
    );
};

// Everything except copying the link, guests only get Change password for themselves.
const GuestMenu = ({ boardId, activeBoard, guest, isOwner, onSetPassword, onRemoved }) => {
    const [open, setOpen] = useState(false);
    const name = guest.displayName;

    function confirmThen(message, action, successMessage) {
        globalDialogStore.open(Dialogs.GenericWarning, {
            message,
            continueFunction: async () => {
                try {
                    await action();
                    toastSuccess(successMessage);
                } catch (err) {
                    toastError(err.message);
                }
            },
        });
    }

    async function handleRemove() {
        try {
            await removeBoardGuest(boardId, guest.id);
            toastSuccess(`Removed ${name}`);
            await onRemoved();
        } catch (err) {
            toastError(err.message);
        }
    }

    return (
        <Dropdown
            trigger={
                <IconButton icon={<MdMoreVert />} activate={open} aria-label={`More for ${name}`} />
            }
            open={open}
            onOpenChange={setOpen}
            align="end"
        >
            {isOwner && (
                <>
                    <Dropdown.Item onSelect={() => handleCopyLink(guest, boardId, activeBoard)}>
                        <MdContentCopy /> {`Copy login link`}
                    </Dropdown.Item>
                    <Dropdown.Item
                        onSelect={() =>
                            confirmThen(
                                `Make a new login link for ${name}? Their current link stops working.`,
                                () => replaceBoardGuestLoginLink(boardId, guest.id),
                                `Replaced ${name}'s login link`,
                            )
                        }
                    >
                        <MdAutorenew /> Replace login link
                    </Dropdown.Item>
                </>
            )}
            <Dropdown.Item onSelect={onSetPassword}>
                <MdPassword /> {guest.password_required ? "Change" : "Create"} password
            </Dropdown.Item>
            {isOwner && (
                <>
                    <Dropdown.Item
                        data-danger
                        onSelect={async () => {
                            confirmThen(
                                `Are you sure you want to remove ${name}'s password? They can then access the board through just their unique link, without a password`,
                                async () => {
                                    try {

                                        await clearBoardGuestPassword(boardId, guest.id);
                                        onRemoved();
                                    }
                                    catch (error) { console.log(error) }
                                },
                                `Cleared ${name} password.`,
                            )
                        }}>
                        <MdPassword /> Clear password
                    </Dropdown.Item>
                    {/** @SamiSha99 Set password does the same thing, perhaps we can utilize it somehwere else? */}
                    {/*                     
                    <Dropdown.Item
                        onSelect={() =>
                            confirmThen(
                                `Sign ${name} out on every device and cancel their login link? A password, if they have one, keeps working.`,
                                () => signOutBoardGuest(boardId, guest.id),
                                `Signed out ${name} everywhere`,
                            )
                        }
                    >
                        <MdLogout /> Sign out everywhere
                    </Dropdown.Item> 
                    */}
                    <Dropdown.Separator />
                    <Dropdown.Item
                        data-danger
                        onSelect={() =>
                            globalDialogStore.open(Dialogs.DeleteWarning, {
                                itemName: name,
                                description:
                                    "Their login will be deleted and they'll be signed out.",
                                countdownSeconds: 5,
                                deleteFunction: handleRemove,
                            })
                        }
                    >
                        <MdDelete /> Remove guest
                    </Dropdown.Item>
                </>
            )}
        </Dropdown>
    );
};

