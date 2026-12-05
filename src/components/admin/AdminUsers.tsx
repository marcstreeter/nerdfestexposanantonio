import { useEffect, useState } from "react";
import { Button } from "@/components/ui/shadcn/button";
import {
  adminRequest,
  adminSession,
  adminUsersPath,
} from "@/lib/volunteer-admin";
import {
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
  name: string | null;
  email: string | null;
  role: Role;
  volunteered: boolean;
  enabled: boolean;
  email_verified: boolean;
  current_user: boolean;
};

function UserRow({
  account,
  canEdit,
  save,
}: {
  account: Account;
  canEdit: boolean;
  save: (username: string, role: Role) => Promise<void>;
}) {
  const [role, setRole] = useState(account.role);
  const [saved, setSaved] = useState(account.role);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const eligible = account.enabled && account.email_verified;

  return (
    <li className="admin-user-row grid gap-3 rounded-lg border border-current/30 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <strong className="block wrap-anywhere">
          {account.name || account.email || account.username}
        </strong>
        {account.email && account.email !== account.name && account.name && (
          <span className="block wrap-anywhere">{account.email}</span>
        )}
        <span className="block text-sm wrap-anywhere">{account.username}</span>
        <p className="mt-2 text-sm">
          {account.volunteered
            ? "Volunteer signup submitted"
            : "No volunteer signup"}
          {!account.enabled && " · Disabled account"}
          {account.enabled && !account.email_verified && " · Email unverified"}
        </p>
      </div>
      {canEdit && !account.current_user ? (
        <form
          className="space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || role === saved) return;
            setSaving(true);
            setMessage("");
            try {
              await save(account.username, role);
              setSaved(role);
              setMessage("Role saved.");
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : "The role could not be saved.",
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          <label className="flex items-center gap-2 font-semibold">
            <span>Role</span>
            <select
              className="rounded-md border border-current/40 bg-transparent py-2 pr-8 pl-3"
              value={role}
              disabled={saving}
              onChange={(event) => {
                setRole(event.target.value as Role);
                setMessage("");
              }}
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
          <Button type="submit" disabled={saving || role === saved}>
            {saving ? "Saving…" : "Save role"}
          </Button>
          <p role="status" className="text-sm">
            {message}
          </p>
        </form>
      ) : (
        <p className="font-semibold">
          {roles[account.role]}
          {account.current_user && " (you)"}
        </p>
      )}
    </li>
  );
}

export default function AdminUsers() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [access, setAccess] = useState<
    "loading" | "signin" | "forbidden" | "ready" | "error"
  >("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0);
  const [message, setMessage] = useState("");

  function clearAccounts(state: "signin" | "forbidden") {
    setAccounts([]);
    setNext(null);
    setAccess(state);
  }

  async function request(
    action: "users" | "user-role",
    fields: Record<string, unknown>,
    signal?: AbortSignal,
  ) {
    const user = await adminSession().catch(() => null);
    signal?.throwIfAborted();
    if (!user) {
      clearAccounts("signin");
      throw new Error("Sign in to continue.");
    }
    const deadline = volunteerSessionDeadline(user);
    setExpiresAt(deadline);
    const response = await adminRequest(user, action, fields, signal);
    if (
      Date.now() >= deadline ||
      response.status === 401 ||
      response.status === 403
    ) {
      clearAccounts(response.status === 403 ? "forbidden" : "signin");
      throw new Error("Your admin access has ended.");
    }
    return response;
  }

  async function load(before: string | null, signal?: AbortSignal) {
    const response = await request("users", { before }, signal);
    if (!response.ok) throw new Error("Users could not be loaded.");
    const page: { users: Account[]; next: string | null; can_edit: boolean } =
      await response.json();
    signal?.throwIfAborted();
    setAccounts((previous) =>
      before ? [...previous, ...page.users] : page.users,
    );
    setNext(page.next);
    setCanEdit(page.can_edit);
    setAccess("ready");
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(null, controller.signal).catch(() => {
      if (!controller.signal.aborted)
        setAccess((state) => (state === "loading" ? "error" : state));
    });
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
      () => clearAccounts("signin"),
      Math.max(0, expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  async function save(username: string, role: Role) {
    const response = await request("user-role", { username, role });
    if (response.status === 409)
      throw new Error("This account is no longer eligible for that role.");
    if (!response.ok)
      throw new Error("The role could not be saved. Try again.");
  }

  async function loadMore() {
    setLoadingMore(true);
    setMessage("");
    try {
      await load(next);
    } catch {
      setMessage("More users could not be loaded. Try again.");
    } finally {
      setLoadingMore(false);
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
          <p>Users could not be loaded.</p>
          <Button onClick={() => location.reload()}>Try again</Button>
        </>
      )}
      {access === "ready" && (
        <>
          {!accounts.length && !next && <p>No users found.</p>}
          <ul className="space-y-3">
            {accounts.map((account) => (
              <UserRow
                key={account.username}
                account={account}
                canEdit={canEdit}
                save={save}
              />
            ))}
          </ul>
          {next && (
            <Button onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more users"}
            </Button>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
