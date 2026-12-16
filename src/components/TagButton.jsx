import { useState } from "react";
import { observer } from "mobx-react-lite";
import { MdDeleteOutline, MdEdit, MdMoreVert, MdOutlineSearchOff } from "react-icons/md";
import { RxDragHandleHorizontal } from "react-icons/rx";
import {
    useFilterStore,
    Dialogs,
    globalDialogStore,
    useBoardStore,
    useDataStore,
    useSettingsStore,
    useUserStore,
} from "@/stores";
import { Dropdown, IconButton, FriendAvatar } from "@/components";
import { storeTypes, tagTypes } from "@/models";
import "./TagButton.css";

export const SidebarTagButton = observer(({ tag, isOwn = false }) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [draggedOverDirection, setDraggedOverDirection] = useState(""); // another tag is being dragged over the "bottom" or "top" half of this one, or not ("")
    const filterStore = useFilterStore();
    const settingsStore = useSettingsStore();
    const dataStore = useDataStore();
    const { isOwner, isReadOnly } = useBoardStore();
    const { userInfo } = useUserStore();
    // Dragging tags only edits (reorder, add to game)
    const canDrag = !isReadOnly && tag.isManageableBy({ accountId: userInfo?.id, isOwner });

    // CSS for button different states
    const classes = ["tag-button-container", "sidebar-tbc"];
    if (filterStore.isTagSelected(tag)) classes.push("selected");
    if (filterStore.isTagExcluded(tag)) classes.push("excluded");
    if (filterStore.draggedTag?.id === tag.id) classes.push("being-dragged");
    if (dropdownOpen) classes.push("dd-open");
    if (isOwn) classes.push("own-tag");
    if (!canDrag) classes.push("not-draggable");

    // Handling Custom Sorting, when another tag is being dragged over this one
    const draggedTag = filterStore.draggedTag;
    let onDrop = undefined;
    let onDragOver = undefined;
    let onDragLeave = undefined;
    if (
        draggedTag &&
        settingsStore.board.tagSortMethods.value[tag.type] === storeTypes.custom &&
        draggedTag.type === tag.type &&
        draggedTag.id !== tag.id
    ) {
        const handlePosition = (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            return e.clientY > rect.top + rect.height / 2 ? "bottom" : "top";
        };

        onDrop = (e) => {
            const dropDirection = handlePosition(e);
            dataStore.moveTagCustomPosition(draggedTag, tag, dropDirection);
            setDraggedOverDirection("");
        };
        onDragOver = (e) => {
            setDraggedOverDirection(handlePosition(e));
            e.preventDefault();
        };
        onDragLeave = () => setDraggedOverDirection("");
        if (
            draggedOverDirection &&
            dataStore.isDraggedTagDropzoneNotOnSelf(draggedTag, tag, draggedOverDirection)
        )
            classes.push("dragged-over-" + draggedOverDirection);
    }

    // Handling the tag's Game Count display
    const gameCounterType = settingsStore.user.tagGameCounterDisplay.value;
    const gameCounter = {
        countFiltered: tag.filteredGamesCount,
        countTotal: tag.totalGamesCount,
        none: 0, // 0 is not displayed, so for the "none" option, this shows nothing
    }[gameCounterType];

    const onClick = () => {
        filterStore.toggleTagSelection(tag);
        filterStore.setHoveredTag(null);
    };

    return (
        <div
            className={classes.join(" ")}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
        >
            <span
                role="button"
                className="tag-button"
                tabIndex={0}
                onClick={onClick}
                onContextMenu={(e) => {
                    e.preventDefault(); // don't open right-click context menu
                    setDropdownOpen(true); // open button's dropdown instead
                }}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
                        e.preventDefault();
                        onClick();
                    }
                }}
                onMouseEnter={() => filterStore.setHoveredTag(tag)}
                onMouseLeave={() => filterStore.setHoveredTag(null)}
                draggable={canDrag ? "true" : "false"}
                onDragStart={canDrag ? () => filterStore.setDraggedTag(tag) : undefined} // instead of e.dataTransfer, has more functionality
                onDragEnd={canDrag ? () => filterStore.setDraggedTag(null) : undefined}
            >
                <span className="tag-name-wrapper">
                    {tag.type === tagTypes.friend && <FriendAvatar iconURL={tag.iconURL} />}
                    <span className="tag-name">
                        {tag.name}
                        {isOwn && " (You)"}
                    </span>
                </span>
                <label>{gameCounter !== 0 ? gameCounter : ""}</label>
                {canDrag && <RxDragHandleHorizontal className="hover-drag-indicator" />}
            </span>
            <SidebarTBMenuButton
                tag={tag}
                filterStore={filterStore}
                dropdownOpen={dropdownOpen}
                setDropdownOpen={setDropdownOpen}
            />
        </div>
    );
});

const SidebarTBMenuButton = observer(({ tag, filterStore, dropdownOpen, setDropdownOpen }) => {
    const dataStore = useDataStore();
    const { userInfo } = useUserStore();
    const { isOwner, isReadOnly } = useBoardStore();
    // Friend tags linked to an account can only be managed by the owner or an assigned account
    const canManage = !isReadOnly && tag.isManageableBy({ accountId: userInfo?.id, isOwner });
    const isLinked = !!tag.linkedAccountIds?.length;
    // Deleting a tag removes it from every game (and deletes a linked guest), only the owner can do that
    const canDelete = canManage && isOwner;
    const excludeLabel = filterStore.isTagExcluded(tag) ? "Undo Exclude" : "Exclude";
    const toggleExclusion = () => filterStore.toggleTagExclusion(tag);

    const openEditDialog = () => {
        globalDialogStore.open(Dialogs.EditTag, {
            editingTag: tag,
        });
    };
    const openDeleteDialog = () => {
        globalDialogStore.open(Dialogs.DeleteWarning, {
            itemName: tag.name,
            description: isLinked
                ? "Any guest login linked only to this tag will be deleted and signed out everywhere."
                : undefined,
            countdownSeconds: isLinked ? 5 : 0,
            deleteFunction: () => {
                filterStore.removeFiltersOfTag(tag);
                dataStore.deleteTag(tag);
            },
        });
    };

    return (
        <Dropdown
            trigger={<IconButton icon={<MdMoreVert />} />}
            open={dropdownOpen}
            onOpenChange={setDropdownOpen}
        >
            <Dropdown.Item onClick={toggleExclusion}>
                <MdOutlineSearchOff /> {excludeLabel}
            </Dropdown.Item>
            {canManage && (
                <Dropdown.Item onClick={openEditDialog}>
                    <MdEdit /> Edit
                </Dropdown.Item>
            )}
            {canDelete && (
                <Dropdown.Item data-danger onClick={openDeleteDialog}>
                    <MdDeleteOutline /> Delete
                </Dropdown.Item>
            )}
        </Dropdown>
    );
});
