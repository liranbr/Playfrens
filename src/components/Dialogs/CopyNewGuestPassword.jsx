import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { DialogBase } from "./DialogRoot.jsx";
import { Button } from "@/components";
import { copyToClipboard } from "@/Utils.js";

export function CopyNewGuestPasswordDialog({
    open,
    closeDialog,
    itemName,
    title = `New Password`,
    newPassword,
    countdownSeconds = 0,
}) {
    const [secondsRemaining, setSecondsRemaining] = useState(countdownSeconds);

    useEffect(() => {
        if (!open || secondsRemaining <= 0) return;
        const timer = setTimeout(() => setSecondsRemaining((s) => s - 1), 1000);
        return () => clearTimeout(timer);
    }, [open, secondsRemaining]);

    const handleDelete = () => {
        copyToClipboard(newPassword, "Password copied!");
        closeDialog();
    };

    return (
        <DialogBase open={open} onOpenChange={closeDialog}>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description>
                <b>This password will not be shown again.</b>
                <div className="link-copy-row">{newPassword}</div>
            </Dialog.Description>

            <div className="rx-dialog-footer">
                <Button variant="primary" disabled={secondsRemaining > 0} onClick={handleDelete}>
                    {secondsRemaining > 0 ? `Wait (${secondsRemaining})` : "Copy and Close"}
                </Button>
            </div>
        </DialogBase>
    );
}

