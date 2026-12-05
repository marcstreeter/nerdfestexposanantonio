import { rsvpStore } from "@/stores/rsvp";
import { UserManager, WebStorageStateStore } from "oidc-client-ts";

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
    scope: "openid email",
    automaticSilentRenew: false,
    monitorSession: false,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  }));
}

export async function signOutVolunteer(session = createVolunteerSession()) {
  const metadata = await session.metadataService.getMetadata();
  const logout = new URL("/logout", metadata.authorization_endpoint);
  logout.searchParams.set("client_id", session.settings.client_id);
  logout.searchParams.set("logout_uri", session.settings.redirect_uri);
  await session.removeUser();
  rsvpStore.getState().resetRsvp();
  window.sessionStorage.setItem(
    "volunteer-logout-return",
    window.location.pathname + window.location.search + window.location.hash,
  );
  window.location.assign(logout);
}

export function volunteerReturnUrl(value: unknown) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const fallback = new URL(
    `${base}/volunteer/account/`,
    window.location.origin,
  );
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;

  const url = new URL(value, window.location.origin);
  const legacyAccount = `${base}/volunteer/account`;
  return url.origin === fallback.origin &&
    (url.pathname.replace(/\/$/, "") === legacyAccount ||
      url.pathname.startsWith(`${base}/review-b/`) ||
      url.pathname === `${base}/review-b`)
    ? url
    : fallback;
}
