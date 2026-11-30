import { useEffect, useId, useRef, useState } from "react";
import { Gauge } from "lucide-react";

const messages = [
  "Revving up to 88 mph…",
  "Charging up 1.21 gigawatts…",
  "Dialing the 2400-baud modem…",
  "Saving to a 3½-inch floppy…",
  "Practicing wax on, wax off…",
];

export default function SignupProgress() {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [message, setMessage] = useState(0);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const timer = window.setInterval(
      () => setMessage((index) => (index + 1) % messages.length),
      1700,
    );
    return () => {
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
      <p aria-hidden="true">{messages[message]}</p>
      <progress aria-label="Signup in progress" />
    </dialog>
  );
}
