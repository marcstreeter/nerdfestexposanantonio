import React, { useEffect, useId, useRef, useState } from "react";
import { Check, Info, X } from "lucide-react";
import { useStore } from "zustand";
import { rsvpStore } from "@/stores/rsvp";
import { browserStore } from "@/stores/uuid.ts";
import { rsvpEndpoint } from "@/lib/rsvp-api";
import { Button } from "@/components/ui/shadcn/button";
import { Card } from "@/components/ui/shadcn/card";
import SelectInput from "./SelectedInput.tsx";
import SignupProgress from "./SignupProgress.tsx";
import { volunteerRoles, type VolunteerRole } from "./volunteer-roles";
import NameFirstInput from "@components/ui/forms/NameFirstInput.tsx";
import NameLastInput from "@components/ui/forms/NameLastInput.tsx";
import Checkbox from "@components/ui/forms/Checkbox.tsx";
import EmailInput from "@components/ui/forms/EmailInput.tsx";
import PhoneInput from "@components/ui/forms/PhoneInput.tsx";
import TextAreaInput from "@components/ui/forms/TextAreaInput.tsx";

interface Props {
  volunteerOnly?: boolean;
  additionalVolunteerRoles?: VolunteerRole[];
}

export default function ContactForm({
  volunteerOnly = false,
  additionalVolunteerRoles = [],
}: Props) {
  const [status, setStatus] = useState<
    "idle" | "sending" | "sent" | "volunteer-sent" | "error"
  >("idle");
  const [showFormAgain, setShowFormAgain] = useState(false);
  const [progressInBackground, setProgressInBackground] = useState(false);
  const volunteerAttempt = useRef<{ body: string; id: string } | undefined>(
    undefined,
  );
  const receipt = useRef<HTMLDivElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const [contactMissing, setContactMissing] = useState(false);
  const contactHint = useId();
  const contactWarning = `${contactHint}-warning`;
  const contactDescription = contactMissing
    ? `${contactHint} ${contactWarning}`
    : contactHint;
  const hasVolunteerSignup = useStore(
    rsvpStore,
    ({ hasVolunteerSignup, sent }) =>
      hasVolunteerSignup ||
      sent.some(({ rsvp }) =>
        rsvp.Interests.some((interest) => interest.startsWith("volunteer-")),
      ),
  );
  const busy = status === "sending";
  const volunteerSubmitLabel = hasVolunteerSignup
    ? "Sign up to volunteer again"
    : "Sign up to volunteer";
  const receiptOnly =
    status === "volunteer-sent" ||
    (volunteerOnly && hasVolunteerSignup && !showFormAgain);

  useEffect(() => {
    if (progressInBackground) return;
    if (status === "sent" || status === "volunteer-sent")
      receipt.current?.focus();
    if (status === "error") errorNotice.current?.focus();
  }, [progressInBackground, status]);

  useEffect(() => {
    if (showFormAgain) receipt.current?.focus();
  }, [showFormAgain]);

  useEffect(() => {
    const url = new URL(location.href);
    const role = url.searchParams.get("volunteer");
    if (!role) return;

    const knownRole = [...volunteerRoles, ...additionalVolunteerRoles].some(
      ({ id }) => id === role,
    );
    if (!knownRole) return;

    const { rsvp, setRsvp } = rsvpStore.getState();
    if (!rsvp.Interests.includes(role)) {
      setRsvp({ ...rsvp, Interests: [...rsvp.Interests, role] });
    }
    url.searchParams.delete("volunteer");
    history.replaceState(history.state, "", url);
    if (url.hash === "#signup-volunteering") {
      document.getElementById("signup-volunteering")?.scrollIntoView();
    }
  }, [additionalVolunteerRoles]);

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const {
      rsvp: draft,
      addReservation,
      resetRsvp,
      setRsvp,
      markVolunteerSignup,
    } = rsvpStore.getState();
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
      const bodyData = {
        rsvp_name: JSON.stringify({
          first: rsvp.NameFirst,
          last: rsvp.NameLast,
        }),
        // The existing endpoint requires an attendee total of at least one.
        rsvp_total: volunteerOnly ? 1 : Number(rsvp.Total),
        rsvp_interests: interests,
        rsvp_whoami: browserStore.getState().unique,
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
      setProgressInBackground(false);
      setStatus("sending");
      const response = await fetch(rsvpEndpoint, {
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
      volunteerAttempt.current = undefined;
      if (isVolunteerSubmission) markVolunteerSignup();
      if (volunteerOnly) {
        const draft = rsvpStore.getState().rsvp;
        setRsvp({
          ...draft,
          Interests: draft.Interests.filter(
            (interest) => !interest.startsWith("volunteer-"),
          ),
          VolunteerOther: "",
          Comment: "",
        });
      } else {
        addReservation(rsvp);
        resetRsvp();
      }
      if (isVolunteerSubmission) {
        setShowFormAgain(false);
        setStatus("volunteer-sent");
      } else {
        setStatus("sent");
      }
    } catch {
      setStatus("error");
    }
  };

  const clearStatus = () => {
    if (status === "sent" || status === "error") setStatus("idle");
  };

  if (receiptOnly) {
    return (
      <div
        className="signup-receipt signup-receipt-dismissible"
        tabIndex={-1}
        ref={receipt}
      >
        <button
          className="signup-receipt-close"
          type="button"
          aria-label="Dismiss signup receipt"
          onClick={() => {
            setStatus("idle");
            setShowFormAgain(true);
          }}
        >
          <X size={20} aria-hidden="true" />
        </button>
        <strong role="status">Signup received</strong>
      </div>
    );
  }

  return (
    <form
      method="post"
      onSubmit={handleSubmit}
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
        if (event.nativeEvent.type !== "click") clearStatus();
      }}
      onClickCapture={({ target }) => {
        if (target instanceof Element && target.closest('[role="checkbox"]')) {
          clearStatus();
        }
      }}
    >
      <div
        className={
          status === "sent" ? "signup-receipt" : "signup-receipt signup-repeat"
        }
        role="status"
        tabIndex={-1}
        ref={receipt}
      >
        {(status === "sent" || hasVolunteerSignup) && (
          <>
            {status === "sent" ? (
              <Check aria-hidden="true" />
            ) : (
              <Info aria-hidden="true" />
            )}
            <div>
              <strong>
                {status === "sent"
                  ? "Signup received!"
                  : "Volunteer signup already received"}
              </strong>
              <p>
                {status === "sent"
                  ? "Thanks for signing up for Nerd Fest + Expo."
                  : "A volunteer signup was already sent from this browser. You can still send another."}
              </p>
            </div>
          </>
        )}
      </div>
      <fieldset className="signup-fields" disabled={busy}>
        <Card
          role="region"
          className="signup-card"
          aria-labelledby="signup-details"
        >
          <h2 id="signup-details">Your details</h2>
          <p className="muted">
            {volunteerOnly
              ? "We’ll use your details to contact you about volunteering."
              : "We use your details to plan the expo and contact you about your signup."}
          </p>
          <p id={contactHint}>
            Enter at least one email address or phone number.
          </p>
          <div className="signup-contact">
            <NameFirstInput id="NameFirst" required />
            <NameLastInput id="NameLast" required />
            <EmailInput
              id="ContactEmail"
              label="Email address"
              describedBy={contactDescription}
              invalid={contactMissing || undefined}
            />
            <PhoneInput
              id="ContactPhone"
              label="Phone number"
              describedBy={contactDescription}
              invalid={contactMissing || undefined}
            />
            {contactMissing && (
              <p
                id={contactWarning}
                className="signup-contact-warning"
                role="alert"
              >
                We need an email address or phone number before we can sign you
                up.
              </p>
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
        >
          <h2 id="signup-volunteering">Volunteer opportunities</h2>
          <p className="muted">
            Optional. Choose any roles you’d like to help with.
          </p>
          <Checkbox
            id="Interests"
            other
            otherKey="volunteer-other"
            otherField="VolunteerOther"
            otherLabel="Other volunteer role"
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
        >
          <h2 id="signup-more">Anything else?</h2>
          <div className="signup-extra">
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
            <TextAreaInput id="Comment" label="Additional comments or notes" />
          </div>
        </Card>
        <div className="signup-action">
          <Button type="submit" disabled={busy}>
            {status === "sending"
              ? "Sending…"
              : volunteerOnly
                ? volunteerSubmitLabel
                : "Confirm signup"}
          </Button>
        </div>
      </fieldset>
      <p
        className="signup-status"
        role="status"
        tabIndex={-1}
        ref={errorNotice}
      >
        {busy && progressInBackground && "Your signup is still sending."}
        {status === "error" &&
          "We couldn’t send your signup. Your answers are still here. Please try again."}
      </p>
      {busy && !progressInBackground && (
        <SignupProgress onBackground={() => setProgressInBackground(true)} />
      )}
    </form>
  );
}
