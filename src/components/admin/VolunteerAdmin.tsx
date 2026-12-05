import { useEffect, useState, type SubmitEvent } from "react";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
  volunteerSessionDeadline,
} from "@/lib/volunteer-auth";
import {
  adminRequest,
  adminSession,
  volunteerAdminPath,
} from "@/lib/volunteer-admin";
import { Button } from "@/components/ui/shadcn/button";
import {
  normalizeVolunteerRoleId,
  volunteerRoles,
} from "@/components/signup/volunteer-roles";

type Review = {
  verified: boolean;
  contacted: boolean;
  admitted: boolean;
  notes: string;
};

type Signup = Review & {
  id: number;
  created_at: string;
  name: string;
  interests: unknown;
  contact: {
    email: string | null;
    phone: string | null;
    comment: string | null;
    other_volunteer_role: string | null;
  };
};

const reviewFlags = [
  ["verified", "Verified"],
  ["contacted", "Contacted"],
  ["admitted", "Admitted"],
] as const;

const signupDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/Chicago",
});

function displayName(name: string) {
  try {
    const parsed = JSON.parse(name);
    if (parsed && typeof parsed === "object") {
      return (
        [parsed.first, parsed.last]
          .filter((part) => typeof part === "string" && part.trim())
          .join(" ") || "Unnamed volunteer"
      );
    }
  } catch {
    // Older signups used a plain text name.
  }
  return name.trim() || "Unnamed volunteer";
}

function SignupReview({
  signup,
  save,
}: {
  signup: Signup;
  save: (id: number, changes: Partial<Review>) => Promise<void>;
}) {
  const initial = {
    verified: signup.verified,
    contacted: signup.contacted,
    admitted: signup.admitted,
    notes: signup.notes,
  };
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const keys = ["verified", "contacted", "admitted", "notes"] as const;
  const changed = keys.filter((key) => draft[key] !== saved[key]);
  const { email, phone, comment, other_volunteer_role } = signup.contact;
  const roles = (Array.isArray(signup.interests) ? signup.interests : [])
    .filter(
      (role): role is string =>
        typeof role === "string" && role.startsWith("volunteer-"),
    )
    .map(normalizeVolunteerRoleId)
    .map(
      (role) =>
        volunteerRoles.find(({ id }) => id === role)?.label ??
        (role === "volunteer-other"
          ? other_volunteer_role || "Other"
          : role.slice(10).replaceAll("-", " ")),
    );

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed.length) return;
    setSaving(true);
    setMessage("");
    try {
      await save(
        signup.id,
        Object.fromEntries(changed.map((key) => [key, draft[key]])),
      );
      setSaved(draft);
      setMessage("Review saved.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The review could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="space-y-4 rounded-lg border border-current/25 p-4 sm:p-6">
      <header>
        <h2 className="text-xl! font-bold! tracking-tight! break-words">
          {displayName(signup.name)}
        </h2>
        <time dateTime={signup.created_at}>
          {signupDate.format(new Date(signup.created_at))}
        </time>
      </header>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {email && (
          <a
            className="break-all underline"
            href={`mailto:${encodeURIComponent(email)}`}
          >
            {email}
          </a>
        )}
        {phone && (
          <a className="underline" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
            {phone}
          </a>
        )}
        {!email && !phone && <p>No email or phone on file.</p>}
      </div>
      {roles.length > 0 && (
        <p>
          <strong>Volunteer interests</strong> {roles.join(", ")}
        </p>
      )}
      {comment && (
        <p className="break-words whitespace-pre-wrap">
          <strong>Signup comment</strong> {comment}
        </p>
      )}
      <form onSubmit={submit}>
        <fieldset disabled={saving} className="space-y-3">
          <legend className="mb-2 font-bold">Volunteer review</legend>
          <div className="flex flex-wrap gap-4">
            {reviewFlags.map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  className="accent-(--accent)"
                  checked={draft[key]}
                  onChange={(event) => {
                    setDraft({ ...draft, [key]: event.target.checked });
                    setMessage("");
                  }}
                />
                {label}
              </label>
            ))}
          </div>
          <label className="block">
            <span className="block font-semibold">Internal notes</span>
            <textarea
              className="mt-1 block w-full rounded-md border border-current/35 bg-transparent p-2"
              rows={3}
              maxLength={4000}
              value={draft.notes}
              onChange={(event) => {
                setDraft({ ...draft, notes: event.target.value });
                setMessage("");
              }}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!changed.length || saving}>
              {saving ? "Saving…" : "Save review"}
            </Button>
            <span role="status">{message}</span>
          </div>
        </fieldset>
      </form>
    </article>
  );
}

export default function VolunteerAdmin() {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [access, setAccess] = useState<
    "loading" | "ready" | "signin" | "forbidden" | "error"
  >("loading");
  const [expiresAt, setExpiresAt] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [message, setMessage] = useState("");

  async function request(
    action: "list" | "save",
    fields: Record<string, unknown>,
    signal?: AbortSignal,
  ) {
    const user = await adminSession().catch(() => null);
    if (signal?.aborted) throw signal.reason;
    if (user) setExpiresAt(volunteerSessionDeadline(user));
    const response = user
      ? await adminRequest(user, action, fields, signal)
      : null;
    if (!response || response.status === 401 || response.status === 403) {
      setSignups([]);
      setNext(null);
      setAccess(response?.status === 403 ? "forbidden" : "signin");
      throw new Error("Your admin session has ended.");
    }
    return response;
  }

  async function load(before: number | null, signal?: AbortSignal) {
    const response = await request("list", { before }, signal);
    if (!response.ok) throw new Error("Volunteer signups could not be loaded.");
    const page: { signups: Signup[]; next: number | null } =
      await response.json();
    if (signal?.aborted) return;
    setSignups((rows) =>
      before === null ? page.signups : [...rows, ...page.signups],
    );
    setNext(page.next);
    setAccess("ready");
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(null, controller.signal).catch(() => {
      if (!controller.signal.aborted)
        setAccess((current) => (current === "loading" ? "error" : current));
    });

    // A restored page must fetch the private queue again with a current session.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);

    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(
      () => {
        setSignups([]);
        setNext(null);
        setAccess("signin");
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  async function signIn() {
    setMessage("");
    try {
      await createVolunteerSession().signinRedirect({
        state: volunteerAdminPath,
      });
    } catch {
      setMessage("Sign-in could not be started. Try again.");
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    setMessage("");
    try {
      await load(next);
    } catch {
      setMessage("More signups could not be loaded. Try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function save(id: number, changes: Partial<Review>) {
    const response = await request("save", { id, changes });
    if (response.status === 404)
      throw new Error("This signup is no longer available.");
    if (!response.ok)
      throw new Error("The review could not be saved. Try again.");
  }

  return (
    <div className="space-y-4">
      {access === "loading" && <p role="status">Loading volunteer signups…</p>}
      {access === "signin" && (
        <>
          <p>
            {volunteerAccountsEnabled
              ? "Sign in with an admin account to review volunteer signups."
              : "Volunteer sign-in is unavailable."}
          </p>
          {volunteerAccountsEnabled && (
            <Button onClick={signIn}>Sign in</Button>
          )}
        </>
      )}
      {access === "forbidden" && (
        <p>Volunteer signups are available to admins only.</p>
      )}
      {access === "error" && (
        <>
          <p>Volunteer signups could not be loaded.</p>
          <Button onClick={() => location.reload()}>Try again</Button>
        </>
      )}
      {access === "ready" && (
        <>
          {signups.length === 0 && <p>No volunteer signups yet.</p>}
          {signups.map((signup) => (
            <SignupReview key={signup.id} signup={signup} save={save} />
          ))}
          {next !== null && (
            <Button onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more signups"}
            </Button>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
