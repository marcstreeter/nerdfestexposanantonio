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
  createVolunteerSession,
  signOutVolunteer,
  volunteerAccountsEnabled,
} from "@/lib/volunteer-auth";
import { rsvpStore } from "@/stores/rsvp";
import ContactForm from "./ContactForm";
import {
  normalizeVolunteerRoleId,
  volunteerRoles,
  type VolunteerRole,
} from "./volunteer-roles";

type Signup = { id: number; created_at: string; interests: string[] | null };

async function accountRequest(session: UserManager, action: string, body = {}) {
  let user = await session.getUser();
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
        action === "account-volunteer-profile" ? user.id_token : undefined,
      action,
    }),
    signal: AbortSignal.timeout(30000),
  });
}

interface Props {
  additionalVolunteerRoles?: VolunteerRole[];
  allowLegacySignup?: boolean;
  accountPage?: boolean;
  signOutInMenu?: boolean;
}

export default function VolunteerAccount({
  additionalVolunteerRoles = [],
  allowLegacySignup = false,
  accountPage = false,
  signOutInMenu = false,
}: Props) {
  const sessionRef = useRef<UserManager | null>(null);
  const [user, setUser] = useState<User | null>();
  const [signups, setSignups] = useState<Signup[]>();
  const [profileEmail, setProfileEmail] = useState<string | null>();
  const [profileError, setProfileError] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailSaved, setEmailSaved] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const loadSignups = useCallback(async (session: UserManager) => {
    try {
      const response = await accountRequest(session, "account-volunteer-list");
      if (!response.ok) throw new Error("Could not load signups");
      setSignups((await response.json()).signups);
      setError("");
    } catch {
      setError("We couldn’t load your signups. Try again or sign in again.");
    }
  }, []);

  const loadProfile = useCallback(
    async (session: UserManager, email?: string) => {
      setProfileError("");
      try {
        const response = await accountRequest(
          session,
          "account-volunteer-profile",
          { email },
        );
        if (!response.ok) {
          setProfileError(
            response.status === 400
              ? "Enter a valid email address."
              : "We couldn’t load or save your email. Please try again.",
          );
          return;
        }
        const profile: { email: string | null } = await response.json();
        if (email !== undefined && profile.email !== email) {
          setProfileError("We couldn’t save your email. Please try again.");
          return;
        }
        if (profile.email) {
          const { rsvp, setRsvp } = rsvpStore.getState();
          setRsvp({ ...rsvp, ContactEmail: profile.email });
        }
        setProfileEmail(profile.email);
        if (email !== undefined) setEmailSaved(true);
      } catch {
        setProfileError(
          "We couldn’t load or save your email. Please try again.",
        );
      }
    },
    [],
  );

  async function saveEmail(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const session = sessionRef.current;
    if (!session) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setEmailSaved(false);
    setSavingEmail(true);
    await loadProfile(session, email);
    setSavingEmail(false);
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
          if (currentUser?.expired) currentUser = await session.signinSilent();
        }
        setUser(currentUser);
        if (currentUser)
          await Promise.all([loadSignups(session), loadProfile(session)]);
      } catch {
        setUser(null);
        setError("We couldn’t sign you in. Please try again.");
      }
    }
    void restoreSession();
  }, [loadProfile, loadSignups]);

  const submit = useCallback(
    async (body: string) => {
      const session = sessionRef.current;
      if (!session) throw new Error("Session unavailable");
      const response = await accountRequest(
        session,
        "account-volunteer-submit",
        JSON.parse(body),
      );
      if (response.ok) void loadSignups(session);
      if (response.status === 401)
        setError("Your session expired. Please sign out and sign in again.");
      return response;
    },
    [loadSignups],
  );

  async function changeSession(signOut: boolean) {
    const session = sessionRef.current;
    if (!session) return;
    setWorking(true);
    setError("");
    try {
      if (signOut) {
        await signOutVolunteer(session);
        setUser(null);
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
    return allowLegacySignup ? (
      <ContactForm
        volunteerOnly
        additionalVolunteerRoles={additionalVolunteerRoles}
      />
    ) : (
      <p>Volunteer accounts are currently unavailable.</p>
    );
  }

  if (user === undefined) return <p role="status">Checking your sign-in…</p>;

  const roles = new Map(
    [...volunteerRoles, ...additionalVolunteerRoles].map(({ id, label }) => [
      id,
      label,
    ]),
  );

  return (
    <>
      {error && <p role="alert">{error}</p>}
      {user ? (
        <>
          {!signOutInMenu && (
            <Button
              type="button"
              variant="outline"
              disabled={working}
              onClick={() => void changeSession(true)}
            >
              Sign out
            </Button>
          )}
          <section aria-labelledby="my-volunteer-signups">
            <h2 id="my-volunteer-signups">My Volunteer Signups</h2>
            {error && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (sessionRef.current) void loadSignups(sessionRef.current);
                }}
              >
                Refresh signups
              </Button>
            )}
            {signups === undefined ? (
              !error && <p role="status">Loading signups…</p>
            ) : signups.length === 0 ? (
              <p>You haven’t signed up to volunteer yet.</p>
            ) : (
              <ul>
                {signups.map((signup) => (
                  <li key={signup.id}>
                    {signup.interests
                      ?.map(
                        (id) => roles.get(normalizeVolunteerRoleId(id)) ?? id,
                      )
                      .join(", ") || "Volunteer signup"}
                    {" · "}
                    <time dateTime={signup.created_at}>
                      {new Date(signup.created_at).toLocaleDateString()}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {profileError && <p role="alert">{profileError}</p>}
          {profileEmail === undefined &&
            (profileError ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (sessionRef.current) void loadProfile(sessionRef.current);
                }}
              >
                Retry loading profile
              </Button>
            ) : (
              <p role="status">Loading profile…</p>
            ))}
          {(profileEmail === null ||
            (accountPage && profileEmail !== undefined)) && (
            <form
              className="my-6 grid max-w-md gap-3"
              onSubmit={saveEmail}
              onInput={() => setEmailSaved(false)}
            >
              <label htmlFor="volunteer-profile-email">Email address</label>
              <input
                key={profileEmail}
                id="volunteer-profile-email"
                className="rounded-md border border-current bg-transparent px-3 py-2"
                name="email"
                defaultValue={profileEmail ?? ""}
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
              <Button type="submit" disabled={savingEmail || working}>
                {accountPage ? "Save email" : "Save email and continue"}
              </Button>
              {emailSaved && <p role="status">Email saved.</p>}
            </form>
          )}
          {!accountPage && profileEmail && signups !== undefined && (
            <ContactForm
              volunteerOnly
              additionalVolunteerRoles={additionalVolunteerRoles}
              submitForAccount={submit}
            />
          )}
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
            <h2 className="text-xl font-bold">Sign in to volunteer</h2>
            <p className="text-sm leading-relaxed text-[#d9cfe8]">
              Sign in or create an account to unlock the form and view your
              volunteer signups later.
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
