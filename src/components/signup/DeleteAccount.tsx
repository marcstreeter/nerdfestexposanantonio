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
          <p>This permanently deletes your account and its linked data.</p>
          <p className="wrap-anywhere">
            Type <strong>{phrase}</strong> to confirm.
          </p>
          <label className="grid gap-1">
            Confirmation phrase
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
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="border border-current/35 text-current hover:bg-black/10 hover:text-current"
              disabled={deleting}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!confirmed || deleting}
            >
              {deleting ? "Deleting…" : "Delete account"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
