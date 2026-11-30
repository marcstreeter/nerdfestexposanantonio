import BaseInput from "./BaseInput.tsx";
import type { RSVP } from "@/stores/rsvp";

interface Props {
  label?: string;
  id: keyof RSVP;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
}
export default ({ label = "E-mail", id, ...props }: Props) => (
  <BaseInput
    id={id}
    label={label}
    autocomplete="email"
    inputType="email"
    inputMode="email"
    pattern={String.raw`[^@\s]+@[^@.\s]+(?:\.[^@.\s]+)+`}
    formatHint="Enter an email address with a full domain, like name@example.com."
    {...props}
  />
);
