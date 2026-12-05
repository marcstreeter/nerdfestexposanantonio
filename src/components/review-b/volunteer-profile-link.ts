import type { User } from "oidc-client-ts";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
  signOutVolunteer,
} from "@/lib/volunteer-auth";

const menus = document.querySelectorAll<HTMLDetailsElement>(
  "[data-volunteer-profile]",
);

function renderProfile(user: User | null) {
  const profile = user && !user.expired ? user.profile : null;
  const displayName =
    profile?.name?.trim() ||
    [profile?.given_name, profile?.family_name].filter(Boolean).join(" ") ||
    profile?.email ||
    "";
  for (const menu of menus) {
    const name = menu.querySelector<HTMLElement>("[data-profile-name]");
    if (name) {
      name.textContent = displayName;
      name.hidden = !displayName;
    }
    menu
      .querySelector("[data-profile-sign-out]")
      ?.toggleAttribute("hidden", !profile);
  }
}

if (volunteerAccountsEnabled && menus.length) {
  const session = createVolunteerSession();
  const clearProfile = () => renderProfile(null);
  session.events.addUserLoaded(renderProfile);
  session.events.addUserUnloaded(clearProfile);
  session.events.addAccessTokenExpired(clearProfile);

  const restoreProfile = () => {
    void session.getUser().then(renderProfile).catch(clearProfile);
  };
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) restoreProfile();
  });
  restoreProfile();
}

for (const menu of menus) {
  const trigger = menu.querySelector("summary");
  const signOut = menu.querySelector<HTMLButtonElement>(
    "[data-profile-sign-out]",
  );
  const error = menu.querySelector<HTMLElement>("[data-profile-error]");
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    event.preventDefault();
    event.stopPropagation();
    menu.open = false;
    trigger?.focus();
  });
  document.addEventListener("click", (event) => {
    if (event.target instanceof Node && !menu.contains(event.target))
      menu.open = false;
  });
  signOut?.addEventListener("click", async () => {
    signOut.disabled = true;
    if (error) error.hidden = true;
    try {
      await signOutVolunteer();
    } catch {
      if (error) {
        error.textContent = "Couldn’t sign out. Please try again.";
        error.hidden = false;
      }
    } finally {
      signOut.disabled = false;
    }
  });
}
