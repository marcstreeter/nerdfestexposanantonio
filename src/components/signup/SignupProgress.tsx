import { useEffect, useId, useRef, useState } from "react";
import { rsvpEndpoint } from "@/lib/rsvp-api";

const fallbackMessages = [
  "Revving up to 141.6 km/h…",
  "Charging up 1,210 megawatts…",
];

interface Props {
  onBackground?: () => void;
}

export default function SignupProgress({ onBackground }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const title = useId();
  const [messages, setMessages] = useState(fallbackMessages);
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const controller = new AbortController();
    void fetch(rsvpEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "signup-progress-messages" }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const { messages } = await response.json();
        if (
          !controller.signal.aborted &&
          Array.isArray(messages) &&
          messages.length > 0 &&
          messages.every(
            (message) => typeof message === "string" && message.trim(),
          )
        ) {
          setMessages(messages);
        }
      })
      .catch(() => {
        // The dialog can keep cycling its built-in phrases.
      });
    return () => {
      controller.abort();
      modal?.close();
    };
  }, []);

  useEffect(() => {
    const delay = Math.min(5000, 1700 + 1650 * Math.log2(messageIndex + 1));
    const timer = window.setTimeout(
      () => setMessageIndex(messageIndex + 1),
      delay,
    );
    return () => window.clearTimeout(timer);
  }, [messageIndex]);

  const sendToBackground = () => {
    dialog.current?.close();
    onBackground?.();
  };

  return (
    <dialog
      ref={dialog}
      className="signup-progress"
      aria-labelledby={title}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (startedOnBackdrop.current && event.target === event.currentTarget) {
          sendToBackground();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        sendToBackground();
      }}
    >
      <div className="signup-progress-panel">
        <h2 id={title}>Sending your signup…</h2>
        <p aria-hidden="true">{messages[messageIndex % messages.length]}</p>
        <div
          className="signup-progress-bar"
          role="progressbar"
          aria-label="Signup in progress"
        />
      </div>
    </dialog>
  );
}
