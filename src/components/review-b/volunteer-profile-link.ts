import type { User } from "oidc-client-ts";
import { adminRequest } from "@/lib/volunteer-admin";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
  signOutVolunteer,
  volunteerSessionDeadline,
} from "@/lib/volunteer-auth";

const menus = Array.from(
  document.querySelectorAll<HTMLDetailsElement>("[data-volunteer-profile]"),
  (menu) => ({
    menu,
    trigger: menu.querySelector("summary")!,
    name: menu.querySelector<HTMLElement>("[data-profile-name]")!,
    settings: menu.querySelector<HTMLAnchorElement>("[data-profile-settings]")!,
    signIn: menu.querySelector<HTMLButtonElement>("[data-profile-sign-in]")!,
    signOut: menu.querySelector<HTMLButtonElement>("[data-profile-sign-out]")!,
    error: menu.querySelector<HTMLElement>("[data-profile-error]")!,
  }),
);

for (const { menu, trigger } of menus) {
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    event.preventDefault();
    event.stopPropagation();
    menu.open = false;
    trigger.focus();
  });
  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  });
}

for (const menu of document.querySelectorAll<HTMLDetailsElement>(
  "details.retro-admin-menu",
)) {
  const summary = menu.querySelector("summary");
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    event.preventDefault();
    event.stopPropagation();
    menu.open = false;
    summary?.focus();
  });
  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  });
}

if (volunteerAccountsEnabled && menus.length) {
  const session = createVolunteerSession();
  let user: User | null = null;
  let working = false;
  const adminLinks = document.querySelectorAll<HTMLElement>(
    "[data-volunteer-admin]",
  );
  let adminCheck: AbortController | undefined;
  let adminExpiry: number | undefined;

  function hideAdminLinks() {
    adminCheck?.abort();
    window.clearTimeout(adminExpiry);
    for (const link of adminLinks) link.hidden = true;
  }

  function updateAdminLinks(user: User | null) {
    hideAdminLinks();
    if (!user || user.expired || !adminLinks.length) return;
    const deadline = volunteerSessionDeadline(user);
    if (Date.now() >= deadline) return;
    const check = new AbortController();
    adminCheck = check;
    void adminRequest(user, "access", {}, check.signal)
      .then(async (response) => {
        if (!response.ok || check.signal.aborted) return;
        const permissions: { volunteers?: boolean; users?: boolean } =
          await response.json();
        if (check.signal.aborted || Date.now() >= deadline || user.expired)
          return;
        for (const menu of adminLinks) {
          const links = menu.querySelectorAll<HTMLAnchorElement>(
            "[data-admin-permission]",
          );
          for (const link of links) {
            link.hidden =
              link.dataset.adminPermission === "users"
                ? !permissions.users
                : !permissions.volunteers;
          }
          menu.hidden = Array.from(links).every((link) => link.hidden);
        }
        adminExpiry = window.setTimeout(hideAdminLinks, deadline - Date.now());
      })
      .catch(() => {});
  }

  window.addEventListener("pagehide", hideAdminLinks);

  const renderProfile = () => {
    const profile = user && !user.expired ? user.profile : null;
    const displayName =
      profile?.name?.trim() ||
      [profile?.given_name, profile?.family_name].filter(Boolean).join(" ") ||
      profile?.email ||
      "";

    for (const { name, settings, signIn, signOut } of menus) {
      name.textContent = displayName;
      name.hidden = !displayName;
      if (profile) {
        settings.href = settings.dataset.profileSettings!;
        settings.removeAttribute("aria-disabled");
      } else {
        settings.removeAttribute("href");
        settings.setAttribute("aria-disabled", "true");
      }
      signIn.hidden = Boolean(profile);
      signIn.disabled = working || signIn.hidden;
      signOut.hidden = !profile;
      signOut.disabled = working || signOut.hidden;
    }
  };

  const updateProfile = (nextUser: User | null) => {
    user = nextUser;
    renderProfile();
    updateAdminLinks(nextUser);
  };
  const clearProfile = () => updateProfile(null);
  session.events.addUserLoaded(updateProfile);
  session.events.addUserUnloaded(clearProfile);
  session.events.addAccessTokenExpired(clearProfile);

  const restoreProfile = () => {
    void session.getUser().then(updateProfile).catch(clearProfile);
  };
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      working = false;
      restoreProfile();
    }
  });
  restoreProfile();

  for (const { signIn, signOut, error } of menus) {
    const changeSession = async (action: "sign in" | "sign out") => {
      working = true;
      error.hidden = true;
      renderProfile();
      try {
        if (action === "sign in") {
          await session.signinRedirect({
            state: location.pathname + location.search + location.hash,
          });
        } else {
          await signOutVolunteer(session);
        }
      } catch {
        working = false;
        renderProfile();
        error.textContent = `Couldn’t ${action}. Please try again.`;
        error.hidden = false;
      }
    };

    signIn.addEventListener("click", () => void changeSession("sign in"));
    signOut.addEventListener("click", () => void changeSession("sign out"));
  }
}
