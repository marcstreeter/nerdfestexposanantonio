import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/shadcn/button";

interface Props {
  email: string;
  disabled: boolean;
  deleteAccount: (confirmation: string) => Promise<void>;
}

export default function DeleteAccount({
  email,
  disabled,
  deleteAccount,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const phrase = `Delete the account ${email}`;
  const confirmed = confirmation === phrase;

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        className="min-h-12"
        disabled={disabled || deleting}
        onClick={() => {
          setConfirmation("");
          setError("");
          dialog.current?.showModal();
        }}
      >
        Delete account
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-current/25 bg-[#fff0c4] p-5 text-[#25132d] shadow-xl select-none backdrop:bg-black/60"
        onClick={(event) => {
          const modal = event.currentTarget;
          if (deleting || event.target !== modal) return;
          const { left, right, top, bottom } = modal.getBoundingClientRect();
          if (
            event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom
          )
            modal.close();
        }}
        onCancel={(event) => {
          if (deleting) event.preventDefault();
        }}
      >
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!confirmed || deleting) return;
            setDeleting(true);
            setError("");
            try {
              await deleteAccount(confirmation);
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "Deletion failed. Please try again.",
              );
              setDeleting(false);
            }
          }}
        >
          <h2 id={title} className="text-xl! font-bold!">
            Delete account
          </h2>
          <p>
            This action cannot be undone. This permanently deletes your account
            data.
          </p>
          <label className="grid gap-1">
            <span className="wrap-anywhere">
              Enter <strong>{phrase}</strong> to confirm:
            </span>
            <input
              className="rounded-md border border-current/35 bg-transparent px-3 py-2 select-text"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={deleting}
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-auto min-h-11 rounded-xl border border-[#d1d5db] bg-white text-wrap text-[#30333d] shadow-sm hover:bg-[#f5f6f8] hover:text-[#30333d]"
              disabled={deleting}
              onClick={() => dialog.current?.close()}
            >
              Keep My Account
            </Button>
            <Button
              type="submit"
              variant="destructive"
              className="h-auto min-h-11 rounded-xl border border-[#b81833] bg-linear-to-b from-[#ce2844] to-[#bf1835] text-wrap text-white shadow-sm hover:from-[#bb203a] hover:to-[#a9152f]"
              disabled={!confirmed || deleting}
            >
              {deleting ? "Deleting…" : "Delete Account"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
