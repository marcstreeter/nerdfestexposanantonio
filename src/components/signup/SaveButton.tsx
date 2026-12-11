import { useEffect, useState } from "react";
import { Button } from "@/components/ui/shadcn/button";

type SaveStatus = "idle" | "saving" | "saved" | "error";

function isBusy(status: SaveStatus) {
  return status === "saving" || status === "saved";
}

export function useSaveStatus() {
  const [status, setStatus] = useState<SaveStatus>("idle");

  useEffect(() => {
    if (status !== "saved") return;
    const timer = window.setTimeout(() => setStatus("idle"), 1000);
    return () => window.clearTimeout(timer);
  }, [status]);

  return { status, setStatus, busy: isBusy(status) };
}

export default function SaveButton({
  status,
  label,
  disabled,
  form,
}: {
  status: SaveStatus;
  label: string;
  disabled?: boolean;
  form?: string;
}) {
  return (
    <>
      <Button type="submit" form={form} disabled={disabled || isBusy(status)}>
        {status === "saving" ? (
          <span>
            Saving
            <span className="signup-saving-dots" aria-hidden="true">
              ...
            </span>
          </span>
        ) : status === "saved" ? (
          "Saved."
        ) : (
          label
        )}
      </Button>
      <span className="sr-only" role="status">
        {status === "saving" && "Saving."}
        {status === "saved" && "Saved."}
      </span>
    </>
  );
}
