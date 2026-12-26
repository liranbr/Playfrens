import * as Dialog from "@radix-ui/react-dialog";
import { DialogBase } from "./DialogRoot.jsx";

export function ShareBoardViewingLinkDialog({ open, closeDialog }) {
    return (
        <DialogBase open={open} onOpenChange={closeDialog} xCloseButton={true}>
            <Dialog.Title>Board Viewing Link</Dialog.Title>
            <Dialog.Description>TODO: TEMP!</Dialog.Description>
        </DialogBase>
    );
}
