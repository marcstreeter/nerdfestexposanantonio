import type { User } from "oidc-client-ts";
import { ChevronDown, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/shadcn/button";
import {
  adminRequest,
  adminSession,
  adminUsersPath,
} from "@/lib/volunteer-admin";
import {
  adminUsersCacheKey,
  clearAdminUsersCache,
  createVolunteerSession,
  volunteerAccountsEnabled,
  volunteerSessionDeadline,
} from "@/lib/volunteer-auth";

const roles = {
  attendee: "Attendee",
  volunteer: "Volunteer",
  admin: "Admin",
} as const;
type Role = keyof typeof roles;

type Account = {
  username: string;
  subject?: string;
  name: string | null;
  email: string | null;
  role: Role;
  volunteered: boolean;
  enabled: boolean;
  email_verified: boolean;
  current_user: boolean;
  pseudonym?: string;
  notes?: string;
};

type UserPage = {
  users: Account[];
  next: string | null;
  can_edit: boolean;
  can_edit_notes: boolean;
  can_delete?: boolean;
};
type InternalDetails = { pseudonym: string; notes: string };
type CachedUserPage = { session: string; until: number; page: UserPage };
const cacheLifetimeMs = 60_000;

async function sessionFingerprint(user: User) {
  try {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(user.access_token),
    );
    return Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  } catch {
    return null;
  }
}

function cachedUserPage(session: string): UserPage | undefined {
  try {
    const raw = sessionStorage.getItem(adminUsersCacheKey);
    if (!raw) return;
    const cached: CachedUserPage = JSON.parse(raw);
    if (cached.session === session && Date.now() < cached.until)
      return cached.page;
  } catch {
    // Fetch normally when the browser cache is unavailable.
  }
  clearAdminUsersCache();
}

function cacheUserPage(session: string, user: User, page: UserPage) {
  const until = Math.min(
    Date.now() + cacheLifetimeMs,
    volunteerSessionDeadline(user),
    (user.expires_at ?? 0) * 1000,
  );
  try {
    sessionStorage.setItem(
      adminUsersCacheKey,
      JSON.stringify({ session, until, page }),
    );
  } catch {
    // A successful directory response can still be displayed without caching.
  }
}

const roleColors: Record<Role, string> = {
  attendee: "text-(--muted)",
  volunteer: "fill-[#55d6ce] text-[#146363]",
  admin: "fill-[#4e245f] text-[#4e245f]",
};

function UserRow({
  account,
  canEdit,
  canEditNotes,
  saveRole,
  saveNotes,
  deleteAccount,
}: {
  account: Account;
  canEdit: boolean;
  canEditNotes: boolean;
  deleteAccount?: () => Promise<void>;
  saveRole: (username: string, role: Role) => Promise<void>;
  saveNotes: (
    username: string,
    changes: Partial<InternalDetails>,
  ) => Promise<void>;
}) {
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteTitle = useId();
  const confirmationTarget = account.email || account.username;
  const confirmationField = account.email ? "account email" : "username";
  const matchesConfirmation =
    confirmation.trim().toLowerCase() === confirmationTarget.toLowerCase();
  const [roleMessage, setRoleMessage] = useState("");
  const [edits, setEdits] = useState<Partial<InternalDetails>>({});
  const [saving, setSaving] = useState(false);
  const [notesMessage, setNotesMessage] = useState("");
  const name =
    account.pseudonym || account.name || account.email || account.username;
  const saved = {
    pseudonym: account.pseudonym ?? "",
    notes: account.notes ?? "",
  };
  const draft = { ...saved, ...edits };
  const fields = ["pseudonym", "notes"] as const;
  const changed = fields.filter((key) => draft[key] !== saved[key]);
  const eligible = account.enabled && account.email_verified;

  const deleteButton = deleteAccount && (
    <Button
      type="button"
      size="sm"
      variant="destructive"
      className="ml-auto"
      disabled={deleting || saving || pendingRole !== null}
      onClick={() => {
        setConfirmation("");
        setDeleteError("");
        deleteDialog.current?.showModal();
      }}
    >
      Delete account
    </Button>
  );

  function edit(key: keyof InternalDetails, value: string) {
    setEdits((previous) => {
      const next = { ...previous, [key]: value };
      if (value === saved[key]) delete next[key];
      return next;
    });
    setNotesMessage("");
  }

  async function changeRole(role: Role) {
    setPendingRole(role);
    setRoleMessage("");
    try {
      await saveRole(account.username, role);
      setRoleMessage("Role saved.");
    } catch (error) {
      setRoleMessage(
        error instanceof Error ? error.message : "The role could not be saved.",
      );
    } finally {
      setPendingRole(null);
    }
  }

  return (
    <li>
      <details className="admin-user-row group rounded-lg border border-current/25">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent) sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="font-bold wrap-anywhere">{name}</span>
          <span className="flex shrink-0 items-center gap-3">
            <span
              className="group-open:hidden"
              role="img"
              aria-label={roles[account.role]}
              title={roles[account.role]}
            >
              <UserRound
                className={`size-5 ${roleColors[account.role]}`}
                aria-hidden="true"
              />
            </span>
            <ChevronDown
              className="size-5 text-(--accent) group-open:rotate-180"
              aria-hidden="true"
            />
          </span>
        </summary>
        <div className="grid gap-4 border-t border-current/20 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:px-5">
          <div className="min-w-0 space-y-1 text-sm wrap-anywhere">
            {account.name && account.name !== name && (
              <p>
                <strong>Provided name</strong> {account.name}
              </p>
            )}
            {account.email && (
              <p>
                <strong>Email</strong> {account.email}
              </p>
            )}
            <p>
              <strong>Username</strong> {account.username}
            </p>
            <p>
              {account.volunteered
                ? "Volunteer signup submitted"
                : "No volunteer signup"}
            </p>
            {!account.enabled && <p>Disabled account</p>}
            {account.enabled && !account.email_verified && (
              <p>Email unverified</p>
            )}
            {canEdit && !account.current_user ? (
              <label className="mt-2 flex flex-wrap items-center gap-2 font-semibold">
                Role
                <select
                  className="rounded-md border border-current/40 bg-transparent py-1.5 pr-8 pl-2"
                  value={pendingRole ?? account.role}
                  disabled={pendingRole !== null}
                  onChange={(event) =>
                    void changeRole(event.target.value as Role)
                  }
                >
                  {Object.entries(roles).map(([value, label]) => (
                    <option
                      key={value}
                      value={value}
                      disabled={!eligible && value !== "attendee"}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>
                <strong>Role</strong> {roles[account.role]}
                {account.current_user && " (you)"}
              </p>
            )}
            {(pendingRole || roleMessage) && (
              <p role="status">{pendingRole ? "Saving role…" : roleMessage}</p>
            )}
          </div>
          {canEditNotes ? (
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (!changed.length || saving) return;
                setSaving(true);
                setNotesMessage("");
                try {
                  await saveNotes(
                    account.username,
                    Object.fromEntries(changed.map((key) => [key, draft[key]])),
                  );
                  setEdits({});
                  setNotesMessage("Saved.");
                } catch (error) {
                  setNotesMessage(
                    error instanceof Error
                      ? error.message
                      : "The notes could not be saved.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              <fieldset className="grid gap-2" disabled={saving}>
                <label className="grid gap-1 text-sm font-semibold">
                  Internal pseudonym
                  <input
                    className="min-w-0 rounded-md border border-current/35 bg-transparent px-2 py-1.5 font-normal"
                    value={draft.pseudonym}
                    maxLength={100}
                    onChange={(event) => edit("pseudonym", event.target.value)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-semibold">
                  Internal notes
                  <textarea
                    className="min-w-0 rounded-md border border-current/35 bg-transparent px-2 py-1.5 font-normal"
                    rows={2}
                    maxLength={4000}
                    value={draft.notes}
                    onChange={(event) => edit("notes", event.target.value)}
                  />
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!changed.length || saving}
                  >
                    {saving ? "Saving…" : "Save"}
                  </Button>
                  {notesMessage && (
                    <span role="status" className="text-sm">
                      {notesMessage}
                    </span>
                  )}
                  {deleteButton}
                </div>
              </fieldset>
            </form>
          ) : (
            <div className="space-y-1 text-sm wrap-anywhere">
              {saved.pseudonym && (
                <p>
                  <strong>Internal pseudonym</strong> {saved.pseudonym}
                </p>
              )}
              {saved.notes && (
                <p className="whitespace-pre-wrap">
                  <strong>Internal notes</strong> {saved.notes}
                </p>
              )}
              {deleteButton && <div className="flex">{deleteButton}</div>}
            </div>
          )}
        </div>
      </details>
      {deleteAccount && (
        <dialog
          ref={deleteDialog}
          aria-labelledby={deleteTitle}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-current/25 bg-[#fff0c4] p-5 text-[#25132d] shadow-xl backdrop:bg-black/60"
          onCancel={(event) => {
            if (deleting) event.preventDefault();
          }}
        >
          <form
            className="grid gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!matchesConfirmation || deleting) return;
              setDeleting(true);
              setDeleteError("");
              try {
                await deleteAccount();
              } catch (error) {
                setDeleteError(
                  error instanceof Error
                    ? error.message
                    : "Deletion failed. Try again.",
                );
              } finally {
                setDeleting(false);
              }
            }}
          >
            <h2 id={deleteTitle} className="text-xl! font-bold!">
              Delete account
            </h2>
            <p>This permanently deletes the account and its linked data.</p>
            <p className="wrap-anywhere">
              Type <strong>{confirmationTarget}</strong> to confirm.
            </p>
            <label className="grid gap-1">
              Confirm {confirmationField}
              <input
                className="rounded-md border border-current/35 bg-transparent px-3 py-2"
                type={account.email ? "email" : "text"}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={deleting}
                required
              />
            </label>
            {deleteError && <p role="alert">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => deleteDialog.current?.close()}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={!matchesConfirmation || deleting}
              >
                {deleting ? "Deleting…" : "Delete account"}
              </Button>
            </div>
          </form>
        </dialog>
      )}
    </li>
  );
}

export default function AdminUsers() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [canEditNotes, setCanEditNotes] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [access, setAccess] = useState<
    "loading" | "signin" | "forbidden" | "ready" | "error"
  >("loading");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const writes = useRef({ revision: 0, pending: 0 });
  const [expiresAt, setExpiresAt] = useState(0);
  const [message, setMessage] = useState("");

  function clearAccounts(state: "signin" | "forbidden") {
    clearAdminUsersCache();
    setAccounts([]);
    setAccess(state);
  }

  async function currentUser(signal?: AbortSignal) {
    const user = await adminSession().catch(() => null);
    signal?.throwIfAborted();
    if (!user) {
      clearAccounts("signin");
      throw new Error("Sign in to continue.");
    }
    setExpiresAt(volunteerSessionDeadline(user));
    return user;
  }

  async function request(
    user: User,
    action: "users" | "user-role" | "user-notes" | "user-delete",
    fields: Record<string, unknown>,
    signal?: AbortSignal,
  ) {
    const response = await adminRequest(user, action, fields, signal);
    signal?.throwIfAborted();
    if (
      Date.now() >= volunteerSessionDeadline(user) ||
      response.status === 401 ||
      response.status === 403
    ) {
      clearAccounts(response.status === 403 ? "forbidden" : "signin");
      throw new Error("Your admin access has ended.");
    }
    return response;
  }

  async function load(signal: AbortSignal, useCache: boolean) {
    const revision = writes.current.revision;
    const user = await currentUser(signal);
    const session = await sessionFingerprint(user);
    signal.throwIfAborted();

    const cached = session && useCache ? cachedUserPage(session) : undefined;
    let page = cached;
    if (!page) {
      const users: Account[] = [];
      let before: string | null = null;
      let fresh: UserPage;
      do {
        const response = await request(user, "users", { before }, signal);
        if (!response.ok) throw new Error("Users could not be loaded.");
        fresh = await response.json();
        signal.throwIfAborted();
        users.push(...fresh.users);
        before = fresh.next;
      } while (before);
      page = { ...fresh, users };
    }

    if (writes.current.revision === revision && writes.current.pending === 0) {
      setAccounts(page.users);
      setCanEdit(page.can_edit);
      setCanEditNotes(page.can_edit_notes);
      setCanDelete(page.can_delete === true);
      if (session && !cached) cacheUserPage(session, user, page);
    }
    setRefreshFailed(false);
    setAccess("ready");
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    async function poll(useCache = false) {
      try {
        if (!document.hidden) await load(controller.signal, useCache);
      } catch {
        if (!controller.signal.aborted) {
          setRefreshFailed(true);
          setAccess((state) => (state === "loading" ? "error" : state));
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 15_000);
      }
    }

    void poll(true);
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
      () => clearAccounts("signin"),
      Math.max(0, expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  async function updateAccount(
    username: string,
    action: "user-role" | "user-notes" | "user-delete",
    fields: Record<string, unknown>,
  ) {
    writes.current.revision += 1;
    writes.current.pending += 1;
    try {
      const user = await currentUser();
      const response = await request(user, action, { username, ...fields });
      if (action === "user-delete") {
        if (!response.ok)
          throw new Error(
            "Deletion could not be confirmed. Refresh the directory and retry if the account is still listed.",
          );
        clearAdminUsersCache();
        setAccounts((previous) =>
          previous.filter((account) => account.username !== username),
        );
        setMessage("Account and linked volunteer data deleted.");
        return;
      }
      if (response.status === 409)
        throw new Error("This account is no longer eligible for that role.");
      if (!response.ok)
        throw new Error("The change could not be saved. Try again.");
      const result = await response.json();
      const patch =
        action === "user-role" ? { role: result.role } : result.changes;
      clearAdminUsersCache();
      setAccounts((previous) =>
        previous.map((account) =>
          account.username === username ? { ...account, ...patch } : account,
        ),
      );
    } finally {
      writes.current.pending -= 1;
    }
  }

  async function signIn() {
    try {
      await createVolunteerSession().signinRedirect({ state: adminUsersPath });
    } catch {
      setMessage("Sign-in could not be started. Try again.");
    }
  }

  return (
    <div className="space-y-4">
      {access === "loading" && <p role="status">Loading users…</p>}
      {access === "signin" &&
        (volunteerAccountsEnabled ? (
          <>
            <p>Sign in to view the user directory.</p>
            <Button onClick={signIn}>Sign in</Button>
          </>
        ) : (
          <p>Sign-in is unavailable.</p>
        ))}
      {access === "forbidden" && (
        <p>Your account doesn’t have permission to view the user directory.</p>
      )}
      {access === "error" && (
        <>
          <p>Users could not be loaded. Retrying automatically.</p>
          <Button onClick={() => location.reload()}>Try again</Button>
        </>
      )}
      {access === "ready" && (
        <>
          {!accounts.length && <p>No users found.</p>}
          <ul className="space-y-2">
            {accounts.map((account) => (
              <UserRow
                key={account.username}
                account={account}
                canEdit={canEdit}
                canEditNotes={canEditNotes}
                deleteAccount={
                  canDelete && !account.current_user && account.subject
                    ? () =>
                        updateAccount(account.username, "user-delete", {
                          subject: account.subject,
                        })
                    : undefined
                }
                saveRole={(username, role) =>
                  updateAccount(username, "user-role", { role })
                }
                saveNotes={(username, changes) =>
                  updateAccount(username, "user-notes", { changes })
                }
              />
            ))}
          </ul>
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
