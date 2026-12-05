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

export function volunteerReturnUrl(value: unknown) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const fallback = new URL(
    `${base}/volunteer/account/`,
    window.location.origin,
  );
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;

  const url = new URL(value, window.location.origin);
  const allowedPaths = [`${base}/volunteer/account`, `${base}/review-b/signup`];
  return url.origin === fallback.origin &&
    allowedPaths.includes(url.pathname.replace(/\/$/, ""))
    ? url
    : fallback;
}
