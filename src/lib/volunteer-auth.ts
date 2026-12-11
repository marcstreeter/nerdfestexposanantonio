import { siteBase } from "@/lib/site-routes";
import { rsvpStore } from "@/stores/rsvp";
import { UserManager, WebStorageStateStore, type User } from "oidc-client-ts";

const authority = import.meta.env.PUBLIC_COGNITO_ISSUER;
const clientId = import.meta.env.PUBLIC_COGNITO_CLIENT_ID;

export const volunteerAccountsEnabled = Boolean(authority && clientId);

let volunteerSession: UserManager | undefined;

export function createVolunteerSession() {
  return (volunteerSession ??= new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: new URL(
      `${import.meta.env.BASE_URL.replace(/\/$/, "")}/callback`,
      window.location.origin,
    ).href,
    response_type: "code",
    scope: "openid email profile",
    automaticSilentRenew: false,
    monitorSession: false,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  }));
}

export const accountDeletedPath = `${siteBase}/account/deleted/`;
export const accountDeletedKey = "volunteer-account-deleted";

export async function signOutVolunteer(
  session = createVolunteerSession(),
  accountDeleted = false,
) {
  try {
    endVolunteerSession();
    rsvpStore.getState().resetRsvp();
    await session.removeUser();
    const metadata = await session.metadataService.getMetadata();
    const logout = new URL("/logout", metadata.authorization_endpoint);
    logout.searchParams.set("client_id", session.settings.client_id);
    logout.searchParams.set("logout_uri", session.settings.redirect_uri);
    if (accountDeleted) sessionStorage.setItem(accountDeletedKey, "true");
    window.location.replace(logout);
  } catch {
    window.location.replace(
      accountDeleted ? accountDeletedPath : `${siteBase}/`,
    );
  }
}

export function volunteerReturnUrl(value: unknown) {
  const fallback = new URL(`${siteBase}/account/`, window.location.origin);
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== fallback.origin) return fallback;

    const path = url.pathname.replace(/\/$/, "");
    const destinations = [
      "/",
      "/events/",
      "/about/",
      "/volunteer/",
      "/account/",
      "/admin/volunteers/",
      "/admin/users/",
      "/admin/deletion-requests/",
    ];
    const destination = destinations.find(
      (candidate) => path === `${siteBase}${candidate.slice(0, -1)}`,
    );
    if (destination) {
      url.pathname = `${siteBase}${destination}`;
      return url;
    }
  } catch {
    return fallback;
  }

  return fallback;
}
export const volunteerCachePrefix = "nerd-fest:volunteer-details:";
const cacheGenerationKey = "nerd-fest:volunteer-cache-generation";

export function volunteerCacheGeneration() {
  try {
    return localStorage.getItem(cacheGenerationKey);
  } catch {
    return null;
  }
}

export function clearVolunteerCache() {
  try {
    localStorage.setItem(cacheGenerationKey, crypto.randomUUID());
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(volunteerCachePrefix)) localStorage.removeItem(key);
    }
  } catch {
    // Sign-in and sign-out can complete when browser storage is unavailable.
  }
}

const sessionLimitMs = 12 * 60 * 60 * 1000;
const sessionDeadlineKey = "volunteer-session-deadline";

export const adminUsersCacheKey = "nerd-fest:admin-users";

export function clearAdminUsersCache() {
  try {
    sessionStorage.removeItem(adminUsersCacheKey);
  } catch {
    // Sign-in and sign-out can complete when browser storage is unavailable.
  }
}

export function startVolunteerSession() {
  sessionStorage.setItem(
    sessionDeadlineKey,
    String(Date.now() + sessionLimitMs),
  );
  clearAdminUsersCache();
  clearVolunteerCache();
}

export function volunteerSessionDeadline(user: User) {
  const saved = Number(sessionStorage.getItem(sessionDeadlineKey));
  if (Number.isFinite(saved) && saved > 0) return saved;
  const issued = user.profile.auth_time ?? user.profile.iat;
  const deadline =
    (typeof issued === "number" ? issued * 1000 : Date.now()) + sessionLimitMs;
  sessionStorage.setItem(sessionDeadlineKey, String(deadline));
  return deadline;
}

export function endVolunteerSession() {
  sessionStorage.removeItem(sessionDeadlineKey);
  clearAdminUsersCache();
  clearVolunteerCache();
}
