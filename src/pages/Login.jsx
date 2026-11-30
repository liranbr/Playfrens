import { useCallback, useState } from "react";
import { Navigate } from "react-router-dom";
import { observer } from "mobx-react-lite";
import { useUserStore } from "@/stores";
import { AccountAuthForm, GuestAuthForm, GuestLinkForm } from "@/components";
import { clearGuestLinkToken, guestLinkToken } from "@/services/GuestLinkToken.js";
import { usePageMeta } from "@/hooks/usePageMeta.js";
import "./Login.css";
import "../components/common/CardPageLayout.css";
import { toastError } from "@/Utils";

const Login = observer(() => {
    const { loading, userInfo } = useUserStore();

    // Present when arriving via a shared board link; carried through every login path so you
    // land back on that board afterward.
    const params = new URLSearchParams(window.location.search);
    const targetBoard = params.get("board");
    const targetGuestName = params.get("guest");

    // Board Guest accounts log in with a username/password.
    const [guestMode, setGuestMode] = useState(!!targetBoard);
    // Or a login link.
    const [linkMode, setLinkMode] = useState(!!(guestLinkToken && targetBoard));
    const exitLinkMode = useCallback(() => {
        clearGuestLinkToken();
        setLinkMode(false);
    }, []);

    usePageMeta({
        title: "Sign in",
        description: "Sign in to Playfrens.",
        path: "/login",
        noindex: true,
    });

    if (loading) return <div className="loading-page">Loading...</div>;
    if (linkMode) {
        return (
            <GuestLinkForm targetBoard={targetBoard} token={guestLinkToken} onExit={exitLinkMode} />
        );
    }
    if (userInfo) return <Navigate to={targetBoard ? `/board/${targetBoard}` : "/board"} replace />;

    if (window.location.search.includes("failed=true")) toastError("Login failed.");

    return guestMode ? (
        <GuestAuthForm
            targetBoard={targetBoard}
            defaultUsername={targetGuestName}
            onBack={() => setGuestMode(false)}
        />
    ) : (
        <AccountAuthForm targetBoard={targetBoard} onGuestModeClick={() => setGuestMode(true)} />
    );
});

export default Login;
