import BaseInput from "./BaseInput.tsx";
import type { RSVP } from "@/stores/rsvp";

const separators = String.raw`[\s\(\).\-]*`;
const digit = String.raw`[0-9]${separators}`;
const northAmerican = String.raw`(?:\+${separators})?1${separators}`;
const international = String.raw`\+${separators}[2-9]${separators}(?:${digit}){7,14}`;
const pattern = String.raw`\s*|${separators}(?:(?:${northAmerican})?(?:${digit}){10}|${international})`;

interface Props {
  label?: string;
  id: keyof RSVP;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
}

export default ({ label = "Phone Number", id, ...props }: Props) => (
  <BaseInput
    id={id}
    label={label}
    inputMode="tel"
    inputType="tel"
    autocomplete="tel"
    pattern={pattern}
    formatHint="Enter a 10-digit US phone number. For international numbers, start with + and the country code."
    {...props}
  />
);
