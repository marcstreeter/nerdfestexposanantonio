import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
} from "react";
import type { User, UserManager } from "oidc-client-ts";
import { Button } from "@/components/ui/shadcn/button";
import { rsvpEndpoint } from "@/lib/rsvp-api";
import {
  endVolunteerSession,
  startVolunteerSession,
  signOutVolunteer,
  volunteerSessionDeadline,
  createVolunteerSession,
  volunteerCacheGeneration,
  volunteerCachePrefix,
  volunteerAccountsEnabled,
} from "@/lib/volunteer-auth";
import { rsvpStore } from "@/stores/rsvp";
import ContactForm from "./ContactForm";
import {
  normalizeVolunteerRoleId,
  type VolunteerRole,
} from "./volunteer-roles";
import NameFirstInput from "@components/ui/forms/NameFirstInput.tsx";
import NameLastInput from "@components/ui/forms/NameLastInput.tsx";
import EmailInput from "@components/ui/forms/EmailInput.tsx";
import PhoneInput from "@components/ui/forms/PhoneInput.tsx";
import { Card } from "@/components/ui/shadcn/card";
import VolunteerContactPreferences, {
  type EventUpdateChannel,
} from "./VolunteerContactPreferences";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const accountTypes = {
  admin: "Admin",
  volunteer: "Volunteer",
  attendee: "Attendee",
};

type VolunteerDetails = {
  account_type: keyof typeof accountTypes;
  profile: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    event_updates: EventUpdateChannel[];
  };
  signup: {
    interests: string[] | null;
    network: { source?: string; comment?: string } | null;
    contact: { comment?: string; other_volunteer_role?: string };
  } | null;
};

function cacheKey({ settings }: UserManager) {
  return `${volunteerCachePrefix}v1:${settings.authority}:${settings.client_id}`;
}

function readCachedDetails(
  session: UserManager,
  user: User,
): VolunteerDetails | undefined {
  try {
    const key = cacheKey(session);
    const cached = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!cached) return;
    if (cached.subject !== user.profile.sub) return;
    const details = cached.details;
    if (
      details &&
      Object.hasOwn(accountTypes, details.account_type) &&
      typeof details.profile?.first_name === "string" &&
      typeof details.profile.last_name === "string" &&
      typeof details.profile.email === "string" &&
      typeof details.profile.phone === "string" &&
      Array.isArray(details.profile.event_updates) &&
      (details.signup === null ||
        (details.signup?.contact &&
          (details.signup.interests === null ||
            (Array.isArray(details.signup.interests) &&
              details.signup.interests.every(
                (role: unknown) => typeof role === "string",
              )))))
    )
      return details;
  } catch {
    // A corrupt cache or unavailable storage falls back to the API.
  }
}

function storeCachedDetails(
  session: UserManager,
  user: User,
  details: VolunteerDetails,
  generation: string | null,
) {
  if (generation !== volunteerCacheGeneration()) return;
  try {
    localStorage.setItem(
      cacheKey(session),
      JSON.stringify({
        subject: user.profile.sub,
        details,
      }),
    );
  } catch {
    // Storage availability does not determine whether the save succeeded.
  }
}

function contactDetails(fields: FormData, eventUpdates: EventUpdateChannel[]) {
  return {
    first_name: String(fields.get("NameFirst") ?? "").trim(),
    last_name: String(fields.get("NameLast") ?? "").trim(),
    email: String(fields.get("ContactEmail") ?? "").trim(),
    phone: String(fields.get("ContactPhone") ?? "").trim(),
    event_updates: eventUpdates,
  };
}

function contactError({
  email,
  phone,
  event_updates,
}: VolunteerDetails["profile"]) {
  if (!email && !phone) return "Enter an email address or phone number.";
  if (event_updates.includes("email") && !email)
    return "Enter an email address to receive email notifications.";
  if (event_updates.includes("sms") && !phone)
    return "Enter a phone number to receive text notifications.";
  return "";
}

async function accountRequest(session: UserManager, action: string, body = {}) {
  let user = await session.getUser();
  if (user && Date.now() >= volunteerSessionDeadline(user))
    throw new Error("Session expired");
  if (user?.expired) user = await session.signinSilent();
  if (!user || user.expired) throw new Error("Session expired");
  return fetch(rsvpEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${user.access_token}`,
    },
    body: JSON.stringify({
      ...body,
      id_token:
        action === "account-volunteer-details" ? user.id_token : undefined,
      action,
    }),
    signal: AbortSignal.timeout(30000),
  });
}

interface Props {
  additionalVolunteerRoles?: VolunteerRole[];
  signupPage?: boolean;
  signOutInMenu?: boolean;
}

export default function VolunteerAccount({
  additionalVolunteerRoles = [],
  signupPage = false,
  signOutInMenu = false,
}: Props) {
  const sessionRef = useRef<UserManager | null>(null);
  const [user, setUser] = useState<User | null>();
  const [details, setDetails] = useState<VolunteerDetails>();
  const activeUser = useRef<User | null>(null);
  const [deadline, setDeadline] = useState<number>();
  const cacheGeneration = useRef<string | null>(null);
  const hasDraft = useRef(false);
  const saveRevision = useRef(0);
  const [refreshError, setRefreshError] = useState("");
  const [channels, setChannels] = useState<EventUpdateChannel[]>([]);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const applyDetails = useCallback((next: VolunteerDetails) => {
    const { profile, signup } = next;
    const { rsvp, setRsvp } = rsvpStore.getState();
    setRsvp({
      ...rsvp,
      NameFirst: profile.first_name,
      NameLast: profile.last_name,
      ContactEmail: profile.email,
      ContactPhone: profile.phone,
      Interests: (signup?.interests ?? []).map(normalizeVolunteerRoleId),
      VolunteerOther: signup?.contact.other_volunteer_role ?? "",
      Network: signup?.network?.source ?? "",
      NetworkOther: signup?.network?.comment ?? "",
      Comment: signup?.contact.comment ?? "",
    });
    hasDraft.current = false;
    setChannels(profile.event_updates);
    setDetails(next);
  }, []);

  const clearAccount = useCallback(() => {
    activeUser.current = null;
    setUser(null);
    setDeadline(undefined);
    setDetails(undefined);
    setChannels([]);
    rsvpStore.getState().resetRsvp();
  }, []);

  const signOut = useCallback(
    async (session: UserManager) => {
      clearAccount();
      await signOutVolunteer(session);
    },
    [clearAccount],
  );

  const expireSession = useCallback(
    async (session: UserManager) => {
      setError("Your session ended after 12 hours. Please sign in again.");
      try {
        await signOut(session);
      } catch {
        setWorking(false);
      }
    },
    [signOut],
  );

  useEffect(() => {
    if (deadline === undefined) return;
    const checkDeadline = () => {
      if (Date.now() >= deadline && sessionRef.current && activeUser.current)
        void expireSession(sessionRef.current);
    };
    const timer = window.setTimeout(
      checkDeadline,
      Math.max(0, deadline - Date.now()),
    );
    window.addEventListener("pageshow", checkDeadline);
    document.addEventListener("visibilitychange", checkDeadline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", checkDeadline);
      document.removeEventListener("visibilitychange", checkDeadline);
    };
  }, [deadline, expireSession]);

  const loadDetails = useCallback(
    async (session: UserManager, currentUser: User) => {
      const revision = saveRevision.current;
      const currentDraft = rsvpStore.getState().rsvp;
      const isCurrent = () =>
        activeUser.current === currentUser && revision === saveRevision.current;
      setRefreshError("");
      try {
        const response = await accountRequest(
          session,
          "account-volunteer-details",
        );
        if (!isCurrent()) return;
        if (response.status === 401) {
          await session.removeUser();
          if (activeUser.current !== currentUser) return;
          if (cacheGeneration.current === volunteerCacheGeneration())
            endVolunteerSession();
          clearAccount();
          setError("Your session expired. Please sign in again.");
          return;
        }
        if (!response.ok) throw new Error("Could not load details");
        const next = await response.json();
        if (!isCurrent()) return;
        storeCachedDetails(session, currentUser, next, cacheGeneration.current);
        if (!hasDraft.current && currentDraft === rsvpStore.getState().rsvp) {
          applyDetails(next);
        }
      } catch {
        if (isCurrent())
          setRefreshError("We couldn’t refresh your volunteer details.");
      }
    },
    [applyDetails, clearAccount],
  );

  async function acceptSave(
    session: UserManager,
    currentUser: User,
    response: Response,
  ) {
    const next = await response.json();
    if (activeUser.current !== currentUser) return;
    // Invalidate refreshes that started before or during the write.
    saveRevision.current++;
    storeCachedDetails(session, currentUser, next, cacheGeneration.current);
    applyDetails(next);
    setRefreshError("");
  }

  async function saveContact(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const session = sessionRef.current;
    const currentUser = activeUser.current;
    if (!session || !currentUser || saving) return;
    const profile = contactDetails(new FormData(event.currentTarget), channels);
    const validation = contactError(profile);
    setSaved(false);
    setError(validation);
    if (validation) return;
    saveRevision.current++;
    setSaving(true);
    try {
      const response = await accountRequest(
        session,
        "account-volunteer-save-profile",
        { profile },
      );
      if (!response.ok) throw new Error("Could not save details");
      await acceptSave(session, currentUser, response);
      setSaved(true);
    } catch {
      setError(
        "We couldn’t save your contact details. Check your entries and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!volunteerAccountsEnabled) return;
    const session = createVolunteerSession();
    sessionRef.current = session;
    async function restoreSession() {
      const url = new URL(window.location.href);
      try {
        let currentUser;
        if (url.searchParams.has("code") || url.searchParams.has("error")) {
          try {
            currentUser = await session.signinRedirectCallback();
            startVolunteerSession();
          } finally {
            for (const parameter of [
              "code",
              "state",
              "error",
              "error_description",
              "iss",
            ]) {
              url.searchParams.delete(parameter);
            }
            window.history.replaceState(null, "", url);
          }
          const role = currentUser.state;
          if (typeof role === "string" && role.startsWith("volunteer-")) {
            url.searchParams.set("volunteer", role);
            window.history.replaceState(null, "", url);
          }
        } else {
          currentUser = await session.getUser();
        }
        if (currentUser) {
          const endsAt = volunteerSessionDeadline(currentUser);
          if (Date.now() >= endsAt) {
            await expireSession(session);
            return;
          }
          if (currentUser.expired) currentUser = await session.signinSilent();
          if (currentUser) setDeadline(endsAt);
        }
        activeUser.current = currentUser;
        if (currentUser) {
          cacheGeneration.current = volunteerCacheGeneration();
          const cached = readCachedDetails(session, currentUser);
          if (cached) applyDetails(cached);
          void loadDetails(session, currentUser);
        }
        setUser(currentUser);
      } catch {
        setUser(null);
        setError("We couldn’t sign you in. Please try again.");
      }
    }
    void restoreSession();
    function restoreFromHistory(event: PageTransitionEvent) {
      const currentUser = activeUser.current;
      if (event.persisted && currentUser)
        void loadDetails(session, currentUser);
    }
    window.addEventListener("pageshow", restoreFromHistory);
    return () => {
      activeUser.current = null;
      window.removeEventListener("pageshow", restoreFromHistory);
    };
  }, [applyDetails, expireSession, loadDetails]);

  async function submit(body: string) {
    const session = sessionRef.current;
    const currentUser = activeUser.current;
    if (!session || !currentUser) throw new Error("Session unavailable");
    const signup = JSON.parse(body);
    const name = JSON.parse(signup.rsvp_name);
    const profile = {
      first_name: name.first,
      last_name: name.last,
      email: signup.rsvp_contact.email,
      phone: signup.rsvp_contact.phone,
      event_updates: channels,
    };
    const validation = contactError(profile);
    setError(validation);
    if (validation) throw new Error(validation);
    saveRevision.current++;
    const response = await accountRequest(
      session,
      "account-volunteer-save-signup",
      { ...signup, profile },
    );
    if (response.ok) await acceptSave(session, currentUser, response);
    if (response.status === 401)
      setError("Your session expired. Please sign out and sign in again.");
    return response;
  }

  async function changeSession(shouldSignOut: boolean) {
    const session = sessionRef.current;
    if (!session) return;
    setWorking(true);
    setError("");
    try {
      if (shouldSignOut) {
        await signOut(session);
      } else {
        await session.signinRedirect({
          state:
            window.location.pathname +
            window.location.search +
            window.location.hash,
        });
      }
    } catch {
      setWorking(false);
      setError("We couldn’t open the sign-in service. Please try again.");
    }
  }

  if (!volunteerAccountsEnabled) {
    return signupPage ? (
      <ContactForm
        volunteerOnly
        additionalVolunteerRoles={additionalVolunteerRoles}
      />
    ) : (
      <p>Accounts are currently unavailable.</p>
    );
  }

  if (user === undefined) return <p role="status">Checking your sign-in…</p>;

  return (
    <>
      {user ? (
        <>
          <div className="signup-account-actions">
            <a
              href={
                signupPage
                  ? `${base}/review-b/volunteer/account/`
                  : `${base}/review-b/signup/`
              }
            >
              {signupPage ? "Account" : "Go to volunteer sign up"}
            </a>
            {!signOutInMenu && (
              <Button
                type="button"
                variant="outline"
                disabled={working || saving}
                onClick={() => void changeSession(true)}
              >
                Sign out
              </Button>
            )}
          </div>
          {!signupPage && error && <p role="alert">{error}</p>}
          {refreshError && (
            <div className="signup-account-actions">
              <p role="status">{refreshError}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (sessionRef.current && activeUser.current)
                    void loadDetails(sessionRef.current, activeUser.current);
                }}
              >
                Retry
              </Button>
            </div>
          )}
          {!details && !refreshError && (
            <p role="status">Loading your volunteer details…</p>
          )}
          <div
            onInputCapture={() => {
              hasDraft.current = true;
            }}
            onChangeCapture={() => {
              hasDraft.current = true;
            }}
          >
            {details &&
              (signupPage ? (
                <ContactForm
                  volunteerOnly
                  additionalVolunteerRoles={additionalVolunteerRoles}
                  submitForAccount={submit}
                  savedSignup={Boolean(details.signup)}
                  contactPreferences={
                    <VolunteerContactPreferences
                      channels={channels}
                      onChange={setChannels}
                    />
                  }
                  accountError={error}
                />
              ) : (
                <form onSubmit={saveContact} onChange={() => setSaved(false)}>
                  <fieldset
                    className="signup-fields"
                    disabled={saving || working}
                  >
                    <div className="signup-field">
                      <label htmlFor="account-type">Account type</label>
                      <input
                        id="account-type"
                        className="form-control"
                        value={accountTypes[details.account_type]}
                        readOnly
                      />
                    </div>
                    <Card className="signup-card">
                      <h2>Your contact details</h2>
                      <div className="signup-contact">
                        <div className="signup-names">
                          <NameFirstInput id="NameFirst" />
                          <NameLastInput id="NameLast" />
                        </div>
                        <EmailInput id="ContactEmail" label="Email address" />
                        <PhoneInput id="ContactPhone" label="Phone number" />
                        <VolunteerContactPreferences
                          channels={channels}
                          onChange={setChannels}
                        />
                      </div>
                    </Card>
                    <Button type="submit">
                      {saving ? "Saving…" : "Save contact details"}
                    </Button>
                    {saved && <p role="status">Contact details saved.</p>}
                  </fieldset>
                </form>
              ))}
          </div>
        </>
      ) : (
        <section className="relative isolate grid min-h-80 place-items-center overflow-hidden rounded-2xl border border-[#797095]/45 px-4 py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 grid content-start gap-5 bg-[#17132e] p-6 opacity-50 blur-[4px] sm:p-10"
          >
            {["Name", "Email address", "Volunteer roles"].map((label) => (
              <div key={label} className="grid gap-2">
                <span>{label}</span>
                <div className="h-11 rounded-lg border border-[#797095] bg-[#0e0c21]" />
              </div>
            ))}
          </div>
          <div className="grid w-full max-w-md justify-items-center gap-4 rounded-xl border border-[#797095] bg-[#15112a] p-6 text-center text-[#fff4ff] shadow-xl sm:p-8">
            <h2 className="text-xl font-bold">Sign in</h2>
            {error && <p role="alert">{error}</p>}
            <p className="text-sm leading-relaxed text-[#d9cfe8]">
              Sign in or create an account to manage your contact details and
              volunteer signup.
            </p>
            <Button
              type="button"
              disabled={working}
              onClick={() => void changeSession(false)}
            >
              {working ? "Opening sign-in…" : "Sign in or create an account"}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
