import { useEffect, useState } from "react";
import { observer } from "mobx-react-lite";
import { useBoardStore, useUserStore } from "@/stores";
import { Button, CardPage } from "@/components";
import { toastError } from "@/Utils";
import * as Avatar from "@radix-ui/react-avatar";
import { MdPerson } from "react-icons/md";

const AccountLabel = ({ name, iconURL, isGuest }) => (
    <>
        <span className="account-label">
            <Avatar.Root className="rx-avatar">
                <Avatar.Image src={iconURL || undefined} referrerPolicy="no-referrer" />
                <Avatar.Fallback className="rx-avatarless" asChild>
                    <MdPerson />
                </Avatar.Fallback>
            </Avatar.Root>
            {`${name}`}
        </span>
        {isGuest &&
            <span>
                {" (guest)"}
            </span>
        }
    </>
);

// Only signs in on click.
export const GuestLinkForm = observer(({ targetBoard, token, onExit }) => {
    const userStore = useUserStore();
    const { userInfo } = userStore;
    const [guest, setGuest] = useState(null);
    const [boardName, setBoardName] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        let cancelled = false;
        userStore.getGuestLinkInfo(targetBoard, token).then((result) => {
            if (cancelled) return;
            if (!result.ok) toastError(result.error);
            // Broken link, or already signed in as this guest.
            if (!result.ok || result.guest.id === userStore.userInfo?.id) return onExit();
            setGuest(result.guest);
            setBoardName(result.board.name);
        });
        return () => {
            cancelled = true;
        };
    }, [userStore, targetBoard, token, onExit]);

    async function handleContinue() {
        if (submitting) return;
        setSubmitting(true);
        const result = await userStore.loginWithGuestLink(targetBoard, token);
        if (!result.ok) {
            toastError(result.error);
            setSubmitting(false);
            return;
        }
        // Full reload to start fresh as the guest.
        window.location.replace(`/board/${targetBoard}`);
    }

    if (!guest) return <div className="loading-page">Loading...</div>;

    const guestLabel =
        <AccountLabel
            name={guest.displayName}
            iconURL={guest.avatarURL}
            isGuest={true}
        />;
    // Someone is already signed in.
    const previousUserLabel =
        !userInfo ? undefined :
            <AccountLabel
                name={`${userInfo.displayName}`}
                iconURL={userInfo.avatar}
                isGuest={userInfo.isGuest}
            />

    return (
        <CardPage.AuthPage>
            <div className="invitation-form">
                <span className="invitation-subtitle">You&apos;ve been invited to the board</span>
                <h2>{boardName ?? "undefined"}</h2>
                <span className="invitation-subtitle">as {guestLabel}</span>
            </div>
            <div className="email-auth-form guest-link-form">
                <small>
                    As a Guest in a Playfrens board, you can see and use the board, but can only
                    control yourself in it, to join or leave games.
                </small>
                <div className="guest-continue-button">
                    {userInfo && (
                        <div className="already-signed-in-notice">
                            <small>
                                You&apos;re already signed in as{" "}{previousUserLabel}.
                                Continuing will replace that, signing you in as {guestLabel}.
                            </small>
                        </div>
                    )}
                    <Button onClick={handleContinue} disabled={submitting}>
                        Continue as {guest.displayName}
                    </Button>
                    {userInfo && (
                        <div className="email-auth-toggles">
                            <button type="button" className="link-like" onClick={onExit}>
                                {`Stay signed in as ${userInfo.displayName}`}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </CardPage.AuthPage>
    );
});
