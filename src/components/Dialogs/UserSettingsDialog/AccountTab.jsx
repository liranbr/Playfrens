import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { Button } from "@/components";
import { Dialogs, globalBoardStore, globalDataStore, globalDialogStore, userStore } from "@/stores";
import { tagTypes } from "@/models";
import { HttpStatus } from "#shared/http.js";
import { toastError, toastSuccess } from "@/Utils";
import { useDelayedButton } from "@/hooks/useDelayedButton.jsx";
import { removeBoardGuest } from "@/APIUtils.js";
import { closeBoardSocket, subscribeToBoard } from "@/services/BoardSocket.js";

const PROVIDER_LABELS = {
    steam: "Steam",
    google: "Google",
    discord: "Discord",
    email: "Email",
};

export const AccountTab = observer(() => {
    const { userInfo } = userStore;
    return (
        <>
            <dl className="account-info">
                <dt>Display Name</dt>
                <dd>{userInfo?.displayName}</dd>
                <dt>Sign-in Method</dt>
                <dd>{userInfo?.isGuest ? "Guest" : PROVIDER_LABELS[userInfo?.provider]}</dd>
                <dt>Stats</dt>
                <dd className="account-data-table">
                    <label>Created:</label>
                    <p>{userInfo?.createdAt.toLocaleDateString()}</p>
                    <label>Games:</label>
                    <p>{globalDataStore.allGames.size}</p>
                    <label>Friends:</label>
                    <p>{globalDataStore.allTags[tagTypes.friend].size}</p>
                </dd>
            </dl>

            {userInfo.isGuest ? <DeleteGuestAccountButton /> : <DeleteAccountButton />}
        </>
    );
});

const DEBUGGING_SKIP_ACCOUNT_DELETION_WARNING = false;
const DeleteAccountButton = () => {
    const { startDelay, delayStarted, delayOngoing, secondsRemaining } = useDelayedButton(
        DEBUGGING_SKIP_ACCOUNT_DELETION_WARNING ? 1 : 10,
    );
    const deleteAccountFunction = async () => {
        try {
            const response = await fetch("/auth/deleteAccount", {
                method: "DELETE",
                credentials: "include",
            });
            if (response.status === HttpStatus.OK) {
                toastSuccess("Account Deleted successfully. Reloading..", "", { silent: true });
                setTimeout(() => window.location.reload(), 3000);
            } else {
                console.error("Failed to delete Account: ", response);
                toastError("Failed to delete Account");
            }
        } catch (err) {
            console.error("Failed to delete Account:", err);
            toastError("Failed to delete Account");
        }
    };

    return !delayStarted ? (
        <Button variant="danger-secondary" onClick={startDelay}>
            Delete Account
        </Button>
    ) : (
        <Button variant="danger" disabled={delayOngoing} onClick={deleteAccountFunction}>
            {delayOngoing ? `Are you sure? (${secondsRemaining}s)` : "Yes, Delete Account"}
        </Button>
    );
};

const DeleteGuestAccountButton = () => {
    const openDialog = () => {
        const { activeBoardId: boardId, activeBoard } = globalBoardStore;
        const ownerName = activeBoard?.owner?.displayName ?? "the board owner";

        const deleteGuestAccount = async () => {
            closeBoardSocket();
            try {
                await removeBoardGuest(boardId, userStore.userInfo.id);
                toastSuccess("Guest account deleted. Signing out..", "", { silent: true });
                setTimeout(() => window.location.assign("/"), 3000);
            } catch (err) {
                subscribeToBoard(boardId);
                toastError(err.message);
            }
        };

        globalDialogStore.open(Dialogs.DeleteWarning, {
            title: "Delete Guest Account",
            itemName: "your guest account",
            description: `You'll be signed out, and your login link and password will stop working. Your friend tag and its games stay on ${ownerName}'s board, and only ${ownerName} can make you a new guest login.`,
            countdownSeconds: 10,
            deleteFunction: deleteGuestAccount,
        });
    };

    return (
        <Button variant="danger-secondary" onClick={openDialog}>
            Delete Guest Account
        </Button>
    );
};
