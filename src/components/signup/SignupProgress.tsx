import { useEffect, useId, useRef, useState } from "react";
import { Gauge } from "lucide-react";
import { rsvpEndpoint } from "@/lib/rsvp-api";

const fallbackMessages = [
  "Revving up to 88 mph…",
  "Charging up 1.21 gigawatts…",
];

export default function SignupProgress() {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [messages, setMessages] = useState(fallbackMessages);
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const controller = new AbortController();
    const timer = window.setInterval(
      () => setMessageIndex((index) => index + 1),
      1700,
    );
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
      window.clearInterval(timer);
      modal?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="signup-progress"
      aria-labelledby={title}
      onCancel={(event) => event.preventDefault()}
    >
      <Gauge aria-hidden="true" />
      <h2 id={title}>Sending your signup…</h2>
      <p aria-hidden="true">{messages[messageIndex % messages.length]}</p>
      <div
        className="signup-progress-bar"
        role="progressbar"
        aria-label="Signup in progress"
      />
    </dialog>
  );
}
