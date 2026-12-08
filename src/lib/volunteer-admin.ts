import type { User } from "oidc-client-ts";
import { siteBase } from "./site-routes";
import { rsvpEndpoint } from "./rsvp-api";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
  volunteerSessionDeadline,
} from "./volunteer-auth";

export const volunteerAdminPath = `${siteBase}/admin/volunteers/`;

export const adminUsersPath = `${siteBase}/admin/users/`;
export const adminDeletionRequestsPath = `${siteBase}/admin/deletion-requests/`;
export const adminLinks = [
  { label: "Volunteers", href: volunteerAdminPath, permission: "volunteers" },
  { label: "Users", href: adminUsersPath, permission: "users" },
  {
    label: "Deletion requests",
    href: adminDeletionRequestsPath,
    permission: "users",
  },
];

export async function adminSession() {
  if (!volunteerAccountsEnabled) return null;
  const session = createVolunteerSession();
  const user = await session.getUser();
  if (!user || Date.now() >= volunteerSessionDeadline(user)) return null;
  return user.expired ? session.signinSilent() : user;
}

export async function adminRequest(
  user: User,
  action:
    | "access"
    | "list"
    | "save"
    | "users"
    | "user-role"
    | "user-notes"
    | "user-delete"
    | "deletion-requests"
    | "resolve-deletion-request",
  fields: Record<string, unknown> = {},
  signal?: AbortSignal,
) {
  return fetch(rsvpEndpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${user.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...fields, action: `admin-volunteer-${action}` }),
    cache: "no-store",
    signal,
  });
}
