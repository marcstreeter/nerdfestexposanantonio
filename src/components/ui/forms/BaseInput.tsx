import { Input } from "@/components/ui/shadcn/input";
import React, { useId, useState } from "react";
import { useStore } from "zustand";
import { rsvpStore, type RSVP } from "@/stores/rsvp";
import {
  type inputType,
  type inputMode,
  type autocomplete,
} from "@/types/html";

interface Props {
  label: string;
  id: keyof RSVP;
  inputType?: inputType;
  inputMode?: inputMode;
  autocomplete?: autocomplete;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
  pattern?: string;
  formatHint?: string;
}

export default function Component({
  label,
  id,
  inputType = "text",
  autocomplete = "on",
  inputMode = "text",
  required = false,
  describedBy,
  invalid,
  pattern,
  formatHint,
}: Props) {
  const value = useStore(rsvpStore, (state) => state.rsvp[id]);
  const [invalidFormat, setInvalidFormat] = useState(false);
  const formatErrorId = useId();
  const description = invalidFormat
    ? [describedBy, formatErrorId].filter(Boolean).join(" ")
    : describedBy;

  const checkFormat = (input: HTMLInputElement) => {
    const { patternMismatch, typeMismatch } = input.validity;
    const message = (patternMismatch || typeMismatch) && formatHint;
    input.setCustomValidity(message || "");
    setInvalidFormat(Boolean(message));
  };

  const handler = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (formatHint) checkFormat(event.currentTarget);
    const store = rsvpStore.getState();
    store.setRsvp({
      ...store.rsvp,
      [id]: event.target.value,
    });
  };
  return (
    <div className="signup-field">
      <label htmlFor={id}>{label}</label>
      <Input
        className="form-control"
        type={inputType}
        id={id}
        name={id}
        inputMode={inputMode}
        autoComplete={autocomplete}
        value={value ?? ""}
        onChange={handler}
        required={required}
        pattern={pattern}
        title={formatHint}
        onInvalid={(event) => {
          if (formatHint) checkFormat(event.currentTarget);
        }}
        aria-describedby={description}
        aria-invalid={invalid || invalidFormat || undefined}
      />
      {invalidFormat && (
        <small id={formatErrorId} className="signup-format-error" role="status">
          {formatHint}
        </small>
      )}
    </div>
  );
}
