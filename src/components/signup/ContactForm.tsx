import React, { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useStore } from "zustand";
import { rsvpStore, type RSVP } from "@/stores/rsvp";
import { getReservationId, saveReservationId } from "@/stores/uuid";
import { rsvpEndpoint } from "@/lib/rsvp-api";
import { Button } from "@/components/ui/shadcn/button";
import { Card } from "@/components/ui/shadcn/card";
import VolunteerContactPreferences, {
  type EventUpdateChannel,
} from "./VolunteerContactPreferences";
import SelectInput from "./SelectedInput.tsx";
import {
  normalizeVolunteerRoleId,
  volunteerRoles,
  type VolunteerRole,
} from "./volunteer-roles";
import NameFirstInput from "@components/ui/forms/NameFirstInput.tsx";
import NameLastInput from "@components/ui/forms/NameLastInput.tsx";
import Checkbox from "@components/ui/forms/Checkbox.tsx";
import EmailInput from "@components/ui/forms/EmailInput.tsx";
import PhoneInput from "@components/ui/forms/PhoneInput.tsx";
import TextAreaInput from "@components/ui/forms/TextAreaInput.tsx";

interface Props {
  volunteerOnly?: boolean;
  additionalVolunteerRoles?: VolunteerRole[];
  submitForAccount?: (body: string) => Promise<Response>;
  savedSignup?: { rsvp: RSVP; channels: EventUpdateChannel[] };
  contactPreferences?: {
    channels: EventUpdateChannel[];
    onChange: (channels: EventUpdateChannel[]) => void;
  };
  accountError?: string;
}

const contactPrompt = "Enter at least one email address or phone number.";

function draftSnapshot(rsvp: RSVP, channels: EventUpdateChannel[] = []) {
  return JSON.stringify({
    ...rsvp,
    ContactEmail: rsvp.ContactEmail.trim(),
    ContactPhone: rsvp.ContactPhone.trim(),
    Interests: [...rsvp.Interests].sort(),
    channels: [...channels].sort(),
  });
}

type LockedSection = "volunteering" | "extras";

function LockedContactWarning({
  active,
  closeButton,
  onDismiss,
}: {
  active: boolean;
  closeButton: React.Ref<HTMLButtonElement>;
  onDismiss: () => void;
}) {
  const messageId = useId();

  return (
    <div className="signup-locked-warning" hidden={!active}>
      <p id={messageId} role="status">
        Enter your contact details before continuing.
      </p>
      <button
        className="signup-dismiss"
        type="button"
        aria-label="Dismiss contact reminder"
        aria-describedby={messageId}
        ref={active ? closeButton : undefined}
        onClick={onDismiss}
      >
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

function readVolunteerDetails(form: HTMLFormElement) {
  const readInput = (name: string) =>
    form.elements.namedItem(name) as HTMLInputElement | null;
  const hasContact = (name: string) => {
    const input = readInput(name);
    return Boolean(
      input?.value.trim() &&
      !input.validity.patternMismatch &&
      !input.validity.typeMismatch,
    );
  };

  return {
    namesReady: Boolean(
      readInput("NameFirst")?.value.trim() &&
      readInput("NameLast")?.value.trim(),
    ),
    contactReady: hasContact("ContactEmail") || hasContact("ContactPhone"),
  };
}

export default function ContactForm({
  volunteerOnly = false,
  additionalVolunteerRoles = [],
  submitForAccount,
  savedSignup: accountSavedSignup,
  contactPreferences,
  accountError,
}: Props) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [localSavedSignup, setLocalSavedSignup] = useState<RSVP>();
  const savedSignup = accountSavedSignup?.rsvp ?? localSavedSignup;
  const draft = useStore(rsvpStore, ({ rsvp }) => rsvp);
  const { NameFirst, NameLast, ContactEmail, ContactPhone } = draft;
  const unchanged =
    savedSignup !== undefined &&
    draftSnapshot(draft, contactPreferences?.channels) ===
      draftSnapshot(savedSignup, accountSavedSignup?.channels);
  const busy = status === "saving" || status === "saved";
  const volunteerAttempt = useRef<{ body: string; id: string } | undefined>(
    undefined,
  );
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [contactMissing, setContactMissing] = useState(false);
  const [familyNotice, setFamilyNotice] = useState<
    "unseen" | "open" | "acknowledged"
  >("unseen");
  const [details, setDetails] = useState({
    namesReady: false,
    contactReady: false,
  });
  const [lockedAttempt, setLockedAttempt] = useState<{
    section: LockedSection;
    trigger: HTMLButtonElement;
  } | null>(null);
  const warningCloseButton = useRef<HTMLButtonElement>(null);
  const volunteerLocked = !details.namesReady || !details.contactReady;
  const needsAcknowledgment =
    volunteerOnly && !savedSignup && familyNotice !== "acknowledged";
  const familyNoticeOpen =
    !savedSignup &&
    (familyNotice === "open" || (needsAcknowledgment && details.namesReady));
  const familySignupHint = useId();
  const acknowledgeButtonId = useId();
  const contactWarning = useId();
  const pendingReservationId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (form.current) setDetails(readVolunteerDetails(form.current));
  }, [NameFirst, NameLast, ContactEmail, ContactPhone]);

  useEffect(() => {
    if (status !== "saved") return;
    const timer = window.setTimeout(() => setStatus("idle"), 1000);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (!volunteerLocked) {
      setLockedAttempt(null);
      return;
    }
    if (!lockedAttempt) return;

    const closeButton = warningCloseButton.current;
    closeButton?.focus({ preventScroll: true });
    closeButton?.closest(".signup-locked-warning")?.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [lockedAttempt, volunteerLocked]);

  const dismissContactWarning = () => {
    lockedAttempt?.trigger.focus({ preventScroll: true });
    setLockedAttempt(null);
  };

  useEffect(() => {
    if (status === "error") errorNotice.current?.focus();
  }, [status]);

  useEffect(() => {
    const url = new URL(location.href);
    const requestedRole = url.searchParams.get("volunteer");
    if (!requestedRole) return;
    const role = normalizeVolunteerRoleId(requestedRole);

    const knownRole = [...volunteerRoles, ...additionalVolunteerRoles].some(
      ({ id }) => id === role,
    );
    if (!knownRole || savedSignup) return;

    const { rsvp, setRsvp } = rsvpStore.getState();
    if (!rsvp.Interests.includes(role)) {
      setRsvp({ ...rsvp, Interests: [...rsvp.Interests, role] });
    }
    url.searchParams.delete("volunteer");
    history.replaceState(history.state, "", url);
    if (url.hash === "#signup-volunteering") {
      document.getElementById("signup-volunteering")?.scrollIntoView();
    }
  }, [additionalVolunteerRoles, savedSignup]);

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || unchanged) return;
    if (volunteerOnly) {
      const { namesReady, contactReady } = readVolunteerDetails(
        event.currentTarget,
      );
      if (!namesReady || !contactReady || needsAcknowledgment) return;
    }

    const { rsvp: draft, setRsvp } = rsvpStore.getState();
    // Some autofill tools update the input without updating the saved draft.
    const fields = new FormData(event.currentTarget);
    const rsvp = {
      ...draft,
      NameFirst: String(fields.get("NameFirst") ?? draft.NameFirst),
      NameLast: String(fields.get("NameLast") ?? draft.NameLast),
      ContactEmail: String(
        fields.get("ContactEmail") ?? draft.ContactEmail,
      ).trim(),
      ContactPhone: String(
        fields.get("ContactPhone") ?? draft.ContactPhone,
      ).trim(),
    };
    if (!rsvp.ContactEmail && !rsvp.ContactPhone) {
      setContactMissing(true);
      event.currentTarget
        .querySelector<HTMLInputElement>("#ContactEmail")
        ?.focus();
      return;
    }
    setContactMissing(false);
    const interests = volunteerOnly
      ? rsvp.Interests.filter((interest) => interest.startsWith("volunteer-"))
      : rsvp.Interests;
    const isVolunteerSubmission =
      volunteerOnly ||
      interests.some((interest) => interest.startsWith("volunteer-"));
    setRsvp(rsvp);

    try {
      const id = submitForAccount
        ? undefined
        : (getReservationId() ??
          (pendingReservationId.current ??= crypto.randomUUID()));
      const bodyData = {
        rsvp_name: JSON.stringify({
          first: rsvp.NameFirst,
          last: rsvp.NameLast,
        }),
        // The existing endpoint requires an attendee total of at least one.
        rsvp_total: volunteerOnly ? 1 : Number(rsvp.Total),
        rsvp_interests: interests,
        rsvp_whoami: id ? { uuid: id } : undefined,
        rsvp_network: {
          source: rsvp.Network,
          comment: rsvp.Network === "other" ? rsvp.NetworkOther : "",
        },
        rsvp_contact: {
          email: rsvp.ContactEmail,
          phone: rsvp.ContactPhone,
          comment: rsvp.Comment,
          signup_type: volunteerOnly ? "volunteer" : undefined,
          other_activity: interests.includes("rsvp-other")
            ? rsvp.InterestsOther
            : undefined,
          other_volunteer_role: interests.includes("volunteer-other")
            ? rsvp.VolunteerOther
            : undefined,
        },
      };
      let body = JSON.stringify(bodyData);
      if (isVolunteerSubmission) {
        if (volunteerAttempt.current?.body !== body) {
          volunteerAttempt.current = { body, id: crypto.randomUUID() };
        }
        body = JSON.stringify({
          ...bodyData,
          volunteer_submission_id: volunteerAttempt.current.id,
        });
      }
      setStatus("saving");
      const response = submitForAccount
        ? await submitForAccount(body)
        : await fetch(rsvpEndpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body,
            signal: AbortSignal.timeout(30000),
          });
      if (!response.ok) {
        throw new Error(`Signup request failed with status ${response.status}`);
      }
      if (id) saveReservationId(id);
      pendingReservationId.current = undefined;
      volunteerAttempt.current = undefined;
      if (!submitForAccount) setLocalSavedSignup(rsvp);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  const clearError = () => {
    if (status === "error") setStatus("idle");
  };

  return (
    <form
      ref={form}
      method="post"
      onSubmit={handleSubmit}
      onInput={(event) => {
        if (
          !(event.target instanceof HTMLInputElement) ||
          !event.target.closest(".signup-contact")
        )
          return;
        setDetails(readVolunteerDetails(event.currentTarget));
      }}
      onChange={(event) => {
        const { target } = event;
        if (
          target instanceof HTMLInputElement &&
          (target.name === "ContactEmail" || target.name === "ContactPhone") &&
          target.value.trim()
        ) {
          setContactMissing(false);
        }
        // Radix dispatches a click from its hidden input when a checkbox resets.
        if (event.nativeEvent.type !== "click") clearError();
      }}
      onClickCapture={({ target }) => {
        if (target instanceof Element && target.closest('[role="checkbox"]')) {
          clearError();
        }
      }}
    >
      <fieldset className="signup-fields" disabled={busy}>
        <Card
          role="region"
          className="signup-card"
          aria-labelledby="signup-details"
        >
          <h2 id="signup-details">Your contact details</h2>
          <p className="muted">
            {volunteerOnly
              ? "We’ll use your details to contact you about volunteering."
              : "We use your details to plan the expo and contact you about your signup."}
          </p>
          <div className="signup-contact">
            <div
              className="signup-names"
              onFocus={() => {
                if (familyNotice === "unseen") setFamilyNotice("open");
              }}
            >
              <NameFirstInput
                id="NameFirst"
                describedBy={familySignupHint}
                required
              />
              <NameLastInput
                id="NameLast"
                describedBy={familySignupHint}
                required
              />
              <div className="signup-family-notice" hidden={!familyNoticeOpen}>
                <p id={familySignupHint}>
                  All ages are welcome, but a parent or guardian must sign up
                  anyone under 18 and provide their own{" "}
                  <span className="signup-family-notice-tail">
                    contact details.
                  </span>
                </p>
                <Button
                  type="button"
                  id={acknowledgeButtonId}
                  aria-describedby={familySignupHint}
                  onClick={() => {
                    const nextInput = !NameFirst.trim()
                      ? "#NameFirst"
                      : !NameLast.trim()
                        ? "#NameLast"
                        : "#ContactEmail";
                    form.current
                      ?.querySelector<HTMLInputElement>(nextInput)
                      ?.focus();
                    setFamilyNotice("acknowledged");
                  }}
                >
                  Agree
                </Button>
              </div>
            </div>
            <EmailInput
              id="ContactEmail"
              label="Email address"
              describedBy={contactMissing ? contactWarning : undefined}
              invalid={contactMissing || undefined}
            />
            <PhoneInput
              id="ContactPhone"
              label="Phone number"
              describedBy={contactMissing ? contactWarning : undefined}
              invalid={contactMissing || undefined}
            />
            {contactMissing && (
              <p
                id={contactWarning}
                className="signup-contact-warning"
                role="alert"
              >
                {contactPrompt}
              </p>
            )}
            {contactPreferences && (
              <VolunteerContactPreferences {...contactPreferences} />
            )}
            {!volunteerOnly && (
              <SelectInput
                stateKey="Total"
                id="Total"
                label="Party size"
                options={["1", "2", "3", "4", "5"]}
                required
              />
            )}
          </div>
        </Card>
        {!volunteerOnly && (
          <Card
            role="region"
            className="signup-card"
            aria-labelledby="signup-activities"
          >
            <h2 id="signup-activities">Activity interests</h2>
            <p className="muted">
              Select any activities you’d like to see or play.
            </p>
            <Checkbox
              id="Interests"
              other
              otherKey="rsvp-other"
              otherLabel="Other activity interest"
              options={[
                { label: "3D Printing in Action", id: "rsvp-event-3dprinting" },
                { label: "Comic Books", id: "rsvp-event-comics" },
                { label: "Dungeons & Dragons", id: "rsvp-games-dnd" },
                { label: "Pokémon", id: "rsvp-games-pokemon" },
                { label: "Magic", id: "rsvp-games-magic" },
                { label: "Team Yankee", id: "rsvp-games-teamyankee" },
                {
                  label: "Tabletop Games for Beginners",
                  id: "rsvp-speaker-tabletop",
                },
                {
                  label: "Tips for Trading Card Grading & Selling",
                  id: "rsvp-speaker-tradingcards",
                },
                {
                  label: "Top 5 Filaments",
                  id: "rsvp-speaker-5filaments",
                },
                { label: "Free raffle giveaways", id: "rsvp-perks-raffle" },
                { label: "Other", id: "rsvp-other" },
              ]}
            />
          </Card>
        )}
        <Card
          role="region"
          className="signup-card"
          aria-labelledby="signup-volunteering"
          data-locked={volunteerLocked || undefined}
        >
          <h2 id="signup-volunteering">Volunteer opportunities</h2>
          <p className="muted">
            Optional. Choose any roles you’d like to help with.
          </p>
          <LockedContactWarning
            active={
              volunteerLocked && lockedAttempt?.section === "volunteering"
            }
            closeButton={warningCloseButton}
            onDismiss={dismissContactWarning}
          />
          <Checkbox
            id="Interests"
            other
            otherKey="volunteer-other"
            otherField="VolunteerOther"
            otherLabel="Other volunteer role"
            onLockedAttempt={
              volunteerLocked
                ? (trigger) =>
                    setLockedAttempt({ section: "volunteering", trigger })
                : undefined
            }
            options={[
              ...volunteerRoles,
              ...additionalVolunteerRoles,
              { label: "Other", id: "volunteer-other" },
            ]}
          />
        </Card>
        <Card
          role="region"
          className="signup-card"
          aria-labelledby="signup-more"
          data-locked={(volunteerOnly && volunteerLocked) || undefined}
        >
          <h2 id="signup-more">Anything else?</h2>
          <LockedContactWarning
            active={volunteerLocked && lockedAttempt?.section === "extras"}
            closeButton={warningCloseButton}
            onDismiss={dismissContactWarning}
          />
          <div className="signup-extra-controls">
            <fieldset
              className="signup-extra"
              disabled={volunteerOnly && volunteerLocked}
              aria-labelledby="signup-more"
            >
              <SelectInput
                stateKey="Network"
                id="rsvp-network-selector"
                label="How did you hear about Nerd Fest + Expo?"
                other
                otherLabel="Other referral source"
                options={[
                  { key: "dragon", value: "Dragon's Lair Alamo Ranch" },
                  {
                    key: "facebookInterest",
                    value: "Interest-Based Facebook Group",
                  },
                  {
                    key: "facebookCommunity",
                    value: "Local Community Facebook Group",
                  },
                  { key: "friend", value: "Friend" },
                  { key: "other", value: "Other" },
                ]}
              />
              <TextAreaInput
                id="Comment"
                label="Additional comments or notes"
              />
            </fieldset>
            {volunteerOnly && volunteerLocked && (
              <button
                className="signup-extra-lock"
                type="button"
                aria-label="Why are the additional details locked?"
                onClick={(event) =>
                  setLockedAttempt({
                    section: "extras",
                    trigger: event.currentTarget,
                  })
                }
              />
            )}
          </div>
        </Card>
        <div className="signup-action">
          <Button
            type="submit"
            disabled={
              busy ||
              unchanged ||
              (volunteerOnly && (volunteerLocked || needsAcknowledgment))
            }
          >
            {status === "saving" ? (
              <span>
                Saving
                <span className="signup-saving-dots" aria-hidden="true">
                  ...
                </span>
              </span>
            ) : status === "saved" ? (
              "Saved."
            ) : savedSignup ? (
              "Update"
            ) : volunteerOnly ? (
              "Sign up to volunteer"
            ) : (
              "Confirm signup"
            )}
          </Button>
          {!volunteerLocked && needsAcknowledgment && (
            <p>
              <a href={`#${acknowledgeButtonId}`}>
                Agree to the family-friendly guidelines
              </a>{" "}
              to sign up.
            </p>
          )}
        </div>
      </fieldset>
      <p
        className="signup-status"
        role="status"
        tabIndex={-1}
        ref={errorNotice}
      >
        {status === "error" &&
          (accountError ||
            "We couldn’t save your signup. Your answers are still here. Please try again.")}
      </p>
      <span className="sr-only" role="status">
        {status === "saving" && "Saving signup."}
        {status === "saved" && "Signup saved."}
      </span>
    </form>
  );
}
