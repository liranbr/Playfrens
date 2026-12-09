import * as Dialog from "@radix-ui/react-dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import {
    Dialogs,
    globalDialogStore,
    globalHintStore,
    useDataStore,
    useSettingsStore,
    useUserStore,
} from "@/stores";
import { Button, Spinner, SearchSelect, InfoIcon, LabelBadge, IconButton } from "@/components";
import { DialogBase } from "./DialogRoot.jsx";
import { createContext, useContext, useEffect, useState } from "react";
import "./GamePageDialog.css";
import "./EditGameDialog.css";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import * as Switch from "@radix-ui/react-switch";
import { storeDisplayNames, storeTypes } from "@/models";
import { getOfficialCoverImageURL, searchTitleOnStore, sgdbDatedTitle } from "@/APIUtils.js";
import { GameCoverDisplay } from "@/components/GameCoverDisplay.jsx";
import { HttpStatus } from "#shared/http.js";
import { STRING_LIMITS } from "#shared/boardLimits.js";
import { BiLogoSteam } from "react-icons/bi";
import { MdClose } from "react-icons/md";
import { observer } from "mobx-react-lite";

const GameEntryContext = createContext(null);

export function EditGameDialog({ open, closeDialog, game = null }) {
    const dataStore = useDataStore();
    const { userInfo } = useUserStore();
    const [title, setTitle] = useState(game?.title ?? "");
    const [focusTitle, setFocusTitle] = useState(true);
    const [coverImageURL, setCoverImageURL] = useState(game?.coverImageURL ?? "");
    const [coverThumbURL, setCoverThumbURL] = useState(game?.coverThumbURL ?? "");
    const [coverIsOfficial, setCoverIsOfficial] = useState(game?.coverIsOfficial ?? false);
    const [sortingTitle, setSortingTitle] = useState(game?.sortingTitle ?? "");
    const [storeType, setStoreType] = useState(game?.storeType ?? "steam");
    const [storeID, setStoreID] = useState(game?.storeID ?? "");
    const [sgdbID, setSgdbID] = useState(game?.sgdbID ?? "");
    const [isAdult, setIsAdult] = useState(game?.isAdult ?? false);
    const [coverIsAdult, setCoverIsAdult] = useState(game?.coverIsAdult ?? false);
    const [sgdbTitle, setSgdbTitle] = useState("");
    const [advancedView, setAdvancedView] = useState(false);

    const isEditing = game != null;
    const dialogTitle = isEditing ? "Edit Game Details" : "Add Game";
    const dialogDescription = isEditing ? `Editing ${game.title}` : "Adding a new game";

    const handleSave = async () => {
        if (isEditing) {
            const editedSuccess = dataStore.editGame(
                game,
                title,
                coverImageURL,
                coverThumbURL,
                coverIsOfficial,
                sortingTitle,
                storeType,
                storeID,
                sgdbID,
                isAdult,
                coverIsAdult,
            );
            if (editedSuccess) closeDialog();
        } else {
            const newGame = dataStore.addGame(
                title,
                coverImageURL,
                coverThumbURL,
                coverIsOfficial,
                sortingTitle,
                storeType,
                storeID,
                sgdbID,
                isAdult,
                coverIsAdult,
            );
            if (newGame) {
                globalDialogStore.insertPrevious(Dialogs.GamePage, { game: newGame });
                closeDialog();
            }
        }
    };

    const saveOnEnter = (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            handleSave();
        }
    };

    const handleGoToImport = () => {
        globalDialogStore.insertPrevious(Dialogs.SteamImport);
        closeDialog();
    };

    return (
        <GameEntryContext
            value={{
                title,
                setTitle,
                focusTitle,
                setFocusTitle,
                coverImageURL,
                setCoverImageURL,
                coverThumbURL,
                setCoverThumbURL,
                coverIsOfficial,
                setCoverIsOfficial,
                isAdult,
                setIsAdult,
                coverIsAdult,
                setCoverIsAdult,
                sortingTitle,
                setSortingTitle,
                storeType,
                setStoreType,
                storeID,
                setStoreID,
                sgdbID,
                setSgdbID,
                sgdbTitle,
                setSgdbTitle,
                userInfo,
                isEditing,
                advancedView,
                saveOnEnter,
                handleGoToImport,
            }}
        >
            <DialogBase
                open={open}
                onOpenChange={closeDialog}
                contentProps={{ forceMount: !isEditing, className: "rx-dialog edit-game-dialog" }}
            >
                <Dialog.Title>{dialogTitle}</Dialog.Title>
                <VisuallyHidden>
                    <Dialog.Description>{dialogDescription}</Dialog.Description>
                </VisuallyHidden>

                {advancedView ? <EditGameBodyAdvanced /> : <EditGameBodySimple />}

                <div className="rx-dialog-footer">
                    <div className="footer-left">
                        <Button variant="ghost" onClick={() => setAdvancedView(!advancedView)}>
                            {advancedView ? "Simple" : "Advanced"}
                        </Button>
                    </div>
                    <Button variant="secondary" onClick={closeDialog}>
                        Cancel
                    </Button>
                    <Button variant="primary" onClick={handleSave}>
                        Save
                    </Button>
                </div>
            </DialogBase>
        </GameEntryContext>
    );
}

function EditGameBodySimple() {
    const { sortingTitle } = useContext(GameEntryContext);
    return (
        <div className="edit-game-body-simple">
            <div className="edit-game-fields">
                <fieldset>
                    <SteamImportHint />

                    <GameSearch />

                    {sortingTitle && <SortingTitle />}
                </fieldset>
            </div>

            <CoverSelector />
        </div>
    );
}

function EditGameBodyAdvanced() {
    const { storeType, storeID, isAdult, setIsAdult } = useContext(GameEntryContext);

    return (
        <div className="edit-game-body-advanced">
            <div className="edit-game-fields">
                <fieldset>
                    <GameSearch />

                    <SortingTitle />

                    <div className="div-vert">
                        <label>
                            Adult Game
                            <InfoIcon message="Flag a game whose main theme focuses on sexual content." />
                        </label>
                        <Switch.Root
                            className="rx-switch"
                            id="adult-game-switch"
                            checked={isAdult}
                            onCheckedChange={setIsAdult}
                        >
                            <Switch.Thumb />
                        </Switch.Root>
                    </div>

                    {storeType !== storeTypes.custom && (
                        <div className="div-vert">
                            <label style={{ color: "#777" }}>
                                {storeDisplayNames[storeType] + " Game ID"}
                            </label>
                            <input value={storeID} />
                        </div>
                    )}

                    <SteamImportHint />
                </fieldset>
            </div>

            <div className="separator-vertical" />

            <CoverSelector />
        </div>
    );
}

function GameSearch() {
    const {
        title,
        setTitle,
        focusTitle,
        setFocusTitle,
        storeType,
        setStoreType,
        setStoreID,
        setSgdbID,
        setSgdbTitle,
        setIsAdult,
        saveOnEnter,
    } = useContext(GameEntryContext);

    const settingsStore = useSettingsStore();
    const includeMatureInSearch = settingsStore.board.toggleShowMatureContent.value;
    const searchTitle = async (query, setResults) =>
        setResults(await searchTitleOnStore(query, storeType, includeMatureInSearch));

    const titlePlaceholder =
        storeType === storeTypes.custom
            ? "Enter title"
            : `Search for a ${storeDisplayNames[storeType]} game`;

    const handleGameSelected = (selectedOption) => {
        setTitle(selectedOption.title);
        setStoreType(selectedOption.storeType);
        setStoreID(selectedOption.storeID);

        if (selectedOption.storeType === storeTypes.steam) setIsAdult(selectedOption.isAdult);
        if (selectedOption.storeType === storeTypes.custom) {
            setSgdbID(selectedOption.sgdbID);
            setSgdbTitle(selectedOption.sgdbTitle);
        }
    };

    return (
        <div className="title-and-toggle">
            <label>Game Title</label>
            <ToggleGroup.Root
                type="single"
                className="rx-toggle-group"
                value={storeType}
                onValueChange={(value) => {
                    if (value) setStoreType(value); // to avoid empty values
                    setFocusTitle(true);
                }}
            >
                {Object.entries(storeDisplayNames)
                    .filter(([key]) => [storeTypes.steam, storeTypes.custom].includes(key)) // other store types not supported yet
                    .map(([key, value]) => (
                        <ToggleGroup.Item key={key} value={key}>
                            {value}
                        </ToggleGroup.Item>
                    ))}
            </ToggleGroup.Root>
            <SearchSelect
                delay={250}
                key={"searchselect-" + storeType} // Remount when switching so we can clear setResults and query, relevant when adding new games.
                value={title}
                onValueChange={setTitle}
                autoFocus={focusTitle}
                onFocus={() => setFocusTitle(false)}
                placeholder={titlePlaceholder}
                onQuery={searchTitle}
                onKeyDown={saveOnEnter}
                onSelect={handleGameSelected}
                maxLength={STRING_LIMITS.GAME_NAME}
            />
        </div>
    );
}

function SortingTitle() {
    const { sortingTitle, setSortingTitle, saveOnEnter } = useContext(GameEntryContext);
    return (
        <div className="div-vert">
            <label>
                Sorting Title
                <LabelBadge />
                <InfoIcon message="Helps sort franchises with irregular titles. e.g. 'Metroid Zero Mission = Metroid 1, Super Metroid = Metroid 3'" />
            </label>
            <input
                value={sortingTitle}
                onChange={(e) => setSortingTitle(e.target.value)}
                onKeyDown={saveOnEnter}
            />
        </div>
    );
}

const SteamImportHint = observer(() => {
    const { isEditing, userInfo, handleGoToImport, advancedView } = useContext(GameEntryContext);
    const STEAM_HINT_KEY = "steam-game-import";
    const hintDismissed = globalHintStore.isDismissed(STEAM_HINT_KEY);
    // in Simple, it's a dismissable hint. in Advanced, it's always visible.
    return (
        (advancedView || !hintDismissed) &&
        !userInfo.isGuest &&
        !isEditing && (
            <div className="steam-import-hint">
                <BiLogoSteam className="steam-import-hint-icon" />
                <p>Have Steam friends? You can import them in one go here:</p>
                <Button variant="secondary" onClick={handleGoToImport}>
                    Steam Import
                </Button>
                {!advancedView && (
                    <IconButton
                        className="steam-import-hint-dismiss"
                        icon={<MdClose />}
                        aria-label="Dismiss"
                        onClick={() =>
                            globalHintStore.dismiss(STEAM_HINT_KEY, "Import Steam Games hint")
                        }
                    />
                )}
            </div>
        )
    );
});

function CoverSelector() {
    const {
        title,
        coverImageURL,
        setCoverImageURL,
        setCoverThumbURL,
        setCoverIsOfficial,
        setCoverIsAdult,
        storeType,
        storeID,
        setSgdbID,
        sgdbTitle,
        setSgdbTitle,
        advancedView,
        saveOnEnter,
    } = useContext(GameEntryContext);
    const [loadingCovers, setLoadingCovers] = useState(false);
    const [animatedOnly, setAnimatedOnly] = useState(false);
    const [coversError, setCoversError] = useState("");

    const searchSgdbTitle = async (query, setResults) =>
        setResults(await searchTitleOnStore(query, "custom"));

    // activated on selecting a Store Game, or selecting an SGDB entry in the SearchSelect below
    const selectSgdbGame = (SgdbGame) => {
        setSgdbID(SgdbGame.id);
        setSgdbTitle(SgdbGame.sgdbTitle);
    };

    // When a Store game is selected, retrieve its sgdb entry and select it
    useEffect(() => {
        if (!(storeType && storeID)) return;
        setLoadingCovers(true); // starting the fetch process. next step is fetching the entry's covers.
        const params = new URLSearchParams({ storeType, storeID, title });
        fetch(`/api/steamgriddb/getGameFromStore?${params}`)
            .then((res) => {
                if (!res.ok)
                    throw new Error(
                        "Failed to fetch the covers database entry for the result. Maybe it isn't a regular game?",
                    );
                return res.json();
            })
            .then((sgdbEntry) => {
                sgdbEntry.sgdbTitle = sgdbDatedTitle(sgdbEntry);
                selectSgdbGame(sgdbEntry);
            })
            .catch((err) => {
                console.error(err);
                setCoversError(err);
            })
            .finally(() => setLoadingCovers(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [storeID]);

    return (
        <div className="cover-art-selector">
            <fieldset>
                {!advancedView && <label>Select Cover Art</label>}
                {advancedView && (
                    <>
                        <label>Cover Art Database Search</label>
                        <SearchSelect
                            delay={250}
                            value={sgdbTitle}
                            onValueChange={setSgdbTitle}
                            placeholder="Enter a [Game Title], or search here directly"
                            onQuery={searchSgdbTitle}
                            onKeyDown={saveOnEnter}
                            onSelect={selectSgdbGame}
                        />

                        <div className="toggle-option">
                            <Switch.Root
                                className="rx-switch"
                                id="animated-covers-switch"
                                checked={animatedOnly}
                                onCheckedChange={setAnimatedOnly}
                            >
                                <Switch.Thumb />
                            </Switch.Root>{" "}
                            Only animated covers
                        </div>

                        <label>Cover Art URL</label>
                        <input
                            value={coverImageURL}
                            onChange={(e) => {
                                setCoverThumbURL(e.target.value);
                                setCoverImageURL(e.target.value);
                                setCoverIsOfficial(false);
                                setCoverIsAdult(false);
                            }}
                            onKeyDown={saveOnEnter}
                            placeholder="Choose a cover, or manually enter URL"
                        />
                    </>
                )}
            </fieldset>

            <CoversGallery
                loadingCovers={loadingCovers}
                setLoadingCovers={setLoadingCovers}
                animatedOnly={animatedOnly}
                coversError={coversError}
                setCoversError={setCoversError}
            />
        </div>
    );
}

function CoversGallery({
    loadingCovers,
    setLoadingCovers,
    animatedOnly,
    coversError,
    setCoversError,
}) {
    const {
        title,
        coverImageURL,
        setCoverImageURL,
        coverThumbURL,
        setCoverThumbURL,
        setCoverIsOfficial,
        coverIsAdult,
        setCoverIsAdult,
        storeType,
        storeID,
        sgdbID,
        sgdbTitle,
    } = useContext(GameEntryContext);
    const { board, user } = useSettingsStore();
    const blurNsfwCovers = user.hideExplicitContent.value;
    const currentCoverImage = () => {
        return {
            url: coverImageURL,
            thumb: coverThumbURL,
            nsfw: coverIsAdult,
            previousSelection: true,
        };
    };
    const [images, setImages] = useState(coverImageURL ? [currentCoverImage()] : []);

    // Whenever a cover is selected, preload its full resolution cover
    useEffect(() => {
        if (!coverImageURL) return;
        const img = new Image();
        img.src = coverImageURL;
    }, [coverImageURL]);

    // Populate the covers from the currently selected cover, official store, and SGDB
    useEffect(() => {
        if ((!title && !sgdbTitle) || (!storeID && !sgdbID)) return;
        setLoadingCovers(true);
        setImages([]);

        const officialCoverReq = getOfficialCoverImageURL(storeType, storeID);

        const params = new URLSearchParams({ sgdbID });
        if (animatedOnly) params.append("animatedOnly", "true");
        if (board.toggleShowMatureContent.value) params.append("nsfw", "any");

        const sgdbReq = fetch(`/api/steamgriddb/getGrids?${params}`).then((res) => {
            if (!res.ok) {
                if (res.status === HttpStatus.NOT_FOUND) return []; // having no results is fine
                throw new Error(`Status ${res.status}, failed to fetch grids for id ${sgdbID}`);
            }
            return res.json();
        });

        // Request the store's cover, and SGDB covers. Then assemble the covers to display;
        // If there is already a selected cover (coverImageURL), it will always be inserted first.
        // Next is the store's cover. If no cover is selected yet, select it.
        // Then all the sgdb covers.
        // .officialOf and .previousSelection are used for their respective [Badges].
        Promise.all([officialCoverReq, sgdbReq])
            .then(([officialCoverImage, sgdbImages]) => {
                let covers = [];
                if (coverImageURL && coverImageURL !== officialCoverImage?.url) {
                    covers.push(currentCoverImage());
                }
                if (officialCoverImage) {
                    if (!coverImageURL) {
                        setCoverImageURL(officialCoverImage.url);
                        setCoverThumbURL(officialCoverImage.thumb);
                        setCoverIsOfficial(true);
                        setCoverIsAdult(false);
                    } else if (coverImageURL === officialCoverImage.url) {
                        officialCoverImage.previousSelection = true;
                        setCoverIsOfficial(true);
                    }
                    officialCoverImage.officialOf = sgdbID;
                    covers.push(officialCoverImage);
                }
                covers.push(...sgdbImages.filter((img) => img.url !== coverImageURL));

                setImages(covers);
            })
            .catch((err) => {
                console.warn(err);
                setCoversError(err);
            })
            .finally(() => setLoadingCovers(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sgdbID, animatedOnly]);

    if (loadingCovers) return <Spinner />;
    if (!images.length) {
        if (coversError) return <div>{"" + coversError}</div>;
        if (sgdbID) return <div>Entry has no covers</div>;
        else
            // no selected entry and no error, means no search has been done yet
            return <div style={{ userSelect: "none" }}>To browse covers, first select a game.</div>;
    }

    return (
        <div className="covers-gallery">
            {images.slice(0, 48).map((cover) => {
                const classes = ["cover-wrapper"];
                if (cover.url === coverImageURL) classes.push("selected-cover");
                if (cover.officialOf === sgdbID) classes.push("official-cover");
                if (cover.previousSelection === true) classes.push("previous-cover");
                return (
                    <div key={cover.url} className={classes.join(" ")}>
                        <GameCoverDisplay
                            src={cover.thumb}
                            className={blurNsfwCovers && cover.nsfw ? "blur" : ""}
                            onClick={() => {
                                setCoverThumbURL(cover.thumb);
                                setCoverImageURL(cover.url);
                                setCoverIsOfficial(cover.officialOf === sgdbID);
                                setCoverIsAdult(cover.nsfw === true);
                            }}
                        />
                    </div>
                );
            })}
        </div>
    );
}
