import { useEffect, useState } from "react";
import { Button } from "@/components/ui/shadcn/button";
import {
  adminDeletionRequestsPath,
  adminRequest,
  adminSession,
  adminUsersPath,
} from "@/lib/volunteer-admin";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
} from "@/lib/volunteer-auth";

type Resolution = "completed" | "not_completed";
type DeletionRequest = {
  id: number;
  email: string | null;
  facebook_user_id?: string | null;
  requested_at: string;
  status: "pending" | Resolution;
  resolved_at: string | null;
  resolution_message: string;
};

const statusLabels = {
  pending: "Pending",
  completed: "Completed",
  not_completed: "Not completed",
};

function RequestRow({
  request,
  onResolve,
}: {
  request: DeletionRequest;
  onResolve: (id: number, status: Resolution, message: string) => Promise<void>;
}) {
  const [status, setStatus] = useState<Resolution>("completed");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <li className="grid gap-2 rounded-lg border border-current/25 p-4">
      <strong className="wrap-anywhere">
        {request.facebook_user_id
          ? `Facebook_${request.facebook_user_id}`
          : request.email}
      </strong>
      <p>Received {new Date(request.requested_at).toLocaleString()}</p>
      <p>
        {statusLabels[request.status]}
        {request.resolved_at &&
          ` · ${new Date(request.resolved_at).toLocaleString()}`}
      </p>
      {request.resolution_message && (
        <p className="wrap-anywhere whitespace-pre-wrap">
          {request.resolution_message}
        </p>
      )}
      {request.status === "pending" && (
        <form
          className="grid gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || (status === "not_completed" && !message.trim()))
              return;
            setSaving(true);
            setError("");
            try {
              await onResolve(request.id, status, message);
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "The outcome could not be saved.",
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          <fieldset className="grid gap-2" disabled={saving}>
            <label className="grid gap-1">
              Outcome
              <select
                className="rounded-md border border-current/35 bg-transparent px-2 py-1"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as Resolution)
                }
              >
                <option value="completed">Completed</option>
                <option value="not_completed">Not completed</option>
              </select>
            </label>
            <label className="grid gap-1">
              {status === "not_completed" ? "Reason" : "Message (optional)"}
              {status === "not_completed" && request.facebook_user_id && (
                <span className="text-sm">
                  Visible to the requester on their status page.
                </span>
              )}
              <textarea
                className="rounded-md border border-current/35 bg-transparent px-2 py-1"
                rows={2}
                maxLength={2000}
                value={message}
                required={status === "not_completed"}
                onChange={(event) => setMessage(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              className="justify-self-start"
              disabled={status === "not_completed" && !message.trim()}
            >
              {saving ? "Saving…" : "Save outcome"}
            </Button>
          </fieldset>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </li>
  );
}

export default function AdminDeletionRequests() {
  const [requests, setRequests] = useState<DeletionRequest[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [access, setAccess] = useState<
    "loading" | "ready" | "signin" | "forbidden" | "error"
  >("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [message, setMessage] = useState("");

  async function load(before?: number, signal?: AbortSignal) {
    setMessage("");
    setLoadingMore(before !== undefined);
    try {
      const user = await adminSession();
      signal?.throwIfAborted();
      if (!user) {
        setRequests([]);
        setAccess("signin");
        return;
      }
      const response = await adminRequest(
        user,
        "deletion-requests",
        { before },
        signal,
      );
      if (response.status === 401 || response.status === 403) {
        setRequests([]);
        setAccess(response.status === 401 ? "signin" : "forbidden");
        return;
      }
      if (!response.ok) throw new Error();
      const page: { requests: DeletionRequest[]; next: number | null } =
        await response.json();
      signal?.throwIfAborted();
      setRequests((current) =>
        before === undefined ? page.requests : [...current, ...page.requests],
      );
      setNext(page.next);
      setAccess("ready");
    } catch {
      if (signal?.aborted) return;
      if (before === undefined) setAccess("error");
      else setMessage("More requests couldn’t be loaded.");
    } finally {
      if (!signal?.aborted) setLoadingMore(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
  }, []);

  async function resolve(id: number, status: Resolution, message: string) {
    const user = await adminSession();
    if (!user) {
      setRequests([]);
      setAccess("signin");
      return;
    }
    const response = await adminRequest(user, "resolve-deletion-request", {
      id,
      status,
      message,
    });
    if (response.status === 401 || response.status === 403) {
      setRequests([]);
      setAccess(response.status === 401 ? "signin" : "forbidden");
      return;
    }
    if (response.status === 409) {
      await load();
      setMessage("This request was already resolved.");
      return;
    }
    if (!response.ok)
      throw new Error("The outcome could not be saved. Try again.");
    await load();
  }

  if (access === "loading") return <p role="status">Loading requests…</p>;
  if (access === "signin")
    return volunteerAccountsEnabled ? (
      <div className="grid gap-2">
        <Button
          className="justify-self-start"
          onClick={async () => {
            try {
              await createVolunteerSession().signinRedirect({
                state: adminDeletionRequestsPath,
              });
            } catch {
              setMessage("Sign-in could not be started. Try again.");
            }
          }}
        >
          Sign in
        </Button>
        {message && <p role="alert">{message}</p>}
      </div>
    ) : (
      <p>Sign-in is unavailable.</p>
    );
  if (access === "forbidden")
    return <p>You don’t have permission to view deletion requests.</p>;
  if (access === "error")
    return (
      <div>
        <p>Requests could not be loaded.</p>
        <Button onClick={() => void load()}>Try again</Button>
      </div>
    );

  return (
    <div className="grid gap-4">
      <p>
        Verify ownership, delete the account in{" "}
        <a className="underline" href={adminUsersPath}>
          Admin Users
        </a>
        , then record the outcome here.
      </p>
      {requests.length ? (
        <ul className="grid gap-3">
          {requests.map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              onResolve={resolve}
            />
          ))}
        </ul>
      ) : (
        <p>No deletion requests.</p>
      )}
      {next !== null && (
        <Button
          className="justify-self-start"
          disabled={loadingMore}
          onClick={() => void load(next)}
        >
          Load older requests
        </Button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
