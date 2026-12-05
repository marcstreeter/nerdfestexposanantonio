import {
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  TicketCheck,
} from "lucide-react";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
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
  ["verified", "Verified", ShieldCheck],
  ["contacted", "Contacted", MessageCircle],
  ["admitted", "Admitted", TicketCheck],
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
  const [edits, setEdits] = useState<Partial<Review>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const draft = { ...signup, ...edits };
  const keys = ["verified", "contacted", "admitted", "notes"] as const;
  const changed = keys.filter((key) => draft[key] !== signup[key]);

  function edit<Key extends keyof Review>(key: Key, value: Review[Key]) {
    setEdits((previous) => {
      const next = { ...previous, [key]: value };
      if (value === signup[key]) delete next[key];
      return next;
    });
    setMessage("");
  }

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
      setEdits({});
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
    <details className="admin-volunteer-row group rounded-lg border border-current/25">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent) sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-bold tracking-tight wrap-anywhere">
            {displayName(signup.name)}
          </span>
          <time className="text-sm text-(--muted)" dateTime={signup.created_at}>
            {signupDate.format(new Date(signup.created_at))}
          </time>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="flex items-center gap-1 group-open:hidden">
            {reviewFlags.map(([key, label, Icon]) => {
              const status = signup[key] ? label : `Not ${label.toLowerCase()}`;
              return (
                <span
                  key={key}
                  role="img"
                  aria-label={status}
                  title={status}
                  className={`grid size-6 place-items-center rounded-full ${signup[key] ? "bg-(--accent) text-(--on-accent)" : "bg-[#e7e0d0] text-[#6b6465]"}`}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
              );
            })}
          </span>
          <ChevronDown
            className="size-5 text-(--accent) group-open:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>
      <div className="space-y-4 border-t border-current/20 px-4 py-4 sm:px-6">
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
            <a
              className="underline"
              href={`tel:${phone.replace(/[^+\d]/g, "")}`}
            >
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
                    onChange={(event) => edit(key, event.target.checked)}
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
                onChange={(event) => edit("notes", event.target.value)}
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
      </div>
    </details>
  );
}

export default function VolunteerAdmin() {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [access, setAccess] = useState<
    "loading" | "ready" | "signin" | "forbidden" | "error"
  >("loading");
  const [expiresAt, setExpiresAt] = useState(0);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const writes = useRef({ revision: 0, pending: 0 });
  const [message, setMessage] = useState("");

  async function request(
    action: "list" | "save",
    fields: Record<string, unknown>,
    signal?: AbortSignal,
  ) {
    const user = await adminSession().catch(() => null);
    if (signal?.aborted) throw signal.reason;
    const deadline = user ? volunteerSessionDeadline(user) : 0;
    if (user) setExpiresAt(deadline);
    const response = user
      ? await adminRequest(user, action, fields, signal)
      : null;
    signal?.throwIfAborted();
    if (
      !response ||
      Date.now() >= deadline ||
      response.status === 401 ||
      response.status === 403
    ) {
      setSignups([]);
      setAccess(response?.status === 403 ? "forbidden" : "signin");
      throw new Error("Your admin session has ended.");
    }
    return response;
  }

  async function load(signal: AbortSignal) {
    const revision = writes.current.revision;
    const rows: Signup[] = [];
    let before: number | null = null;
    do {
      const response = await request("list", { before }, signal);
      if (!response.ok)
        throw new Error("Volunteer signups could not be loaded.");
      const page: { signups: Signup[]; next: number | null } =
        await response.json();
      signal.throwIfAborted();
      rows.push(...page.signups);
      before = page.next;
    } while (before !== null);

    // A refresh that overlaps a save may have read the previous review.
    if (writes.current.revision === revision && writes.current.pending === 0) {
      setSignups(rows);
    }
    setRefreshFailed(false);
    setAccess("ready");
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    async function poll() {
      try {
        if (!document.hidden) await load(controller.signal);
      } catch {
        if (!controller.signal.aborted) {
          setRefreshFailed(true);
          setAccess((current) => (current === "loading" ? "error" : current));
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 15_000);
      }
    }

    void poll();

    // A restored page must fetch the private queue again with a current session.
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(
      () => {
        setSignups([]);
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

  async function save(id: number, changes: Partial<Review>) {
    writes.current.revision += 1;
    writes.current.pending += 1;
    try {
      const response = await request("save", { id, changes });
      if (response.status === 404)
        throw new Error("This signup is no longer available.");
      if (!response.ok)
        throw new Error("The review could not be saved. Try again.");
      setSignups((rows) =>
        rows.map((row) => (row.id === id ? { ...row, ...changes } : row)),
      );
    } finally {
      writes.current.pending -= 1;
    }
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
          <p>Volunteer signups could not be loaded. Retrying automatically.</p>
          <Button onClick={() => location.reload()}>Try again</Button>
        </>
      )}
      {access === "ready" && (
        <>
          {signups.length === 0 && <p>No volunteer signups yet.</p>}
          {signups.map((signup) => (
            <SignupReview key={signup.id} signup={signup} save={save} />
          ))}
          {refreshFailed && (
            <p role="status">
              Couldn’t refresh the list. Retrying automatically.
            </p>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
