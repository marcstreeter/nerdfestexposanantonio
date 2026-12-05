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
  const nameParts = profile?.name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const first = profile?.given_name?.trim() || nameParts[0];
  const last =
    profile?.family_name?.trim() ||
    (nameParts.length > 1 ? nameParts.at(-1) : undefined);
  const initials = [first, last]
    .filter(Boolean)
    .map((name) => Array.from(name ?? "")[0])
    .join("")
    .toLocaleUpperCase();

  for (const link of menus) {
    link.hidden = !profile;
    if (!profile) link.open = false;
    const name = link.querySelector("[data-profile-name]");
    if (name)
      name.textContent =
        profile?.name?.trim() ||
        [first, last].filter(Boolean).join(" ") ||
        profile?.email ||
        "Volunteer account";
    const avatar = link.querySelector(".retro-profile-avatar");
    const text = avatar?.querySelector<HTMLElement>("[data-profile-initials]");
    if (!avatar || !text) continue;

    avatar.querySelector("img")?.remove();
    text.textContent = initials;
    text.hidden = !initials;
    avatar
      .querySelector("[data-profile-icon]")
      ?.toggleAttribute("hidden", Boolean(initials));

    if (profile?.picture) {
      const url = URL.canParse(profile.picture)
        ? new URL(profile.picture)
        : null;
      if (url?.protocol !== "https:" || url.username || url.password) continue;

      const photo = new Image();
      photo.alt = "";
      photo.referrerPolicy = "no-referrer";
      photo.addEventListener("error", () => photo.remove(), { once: true });
      photo.src = url.href;
      avatar.append(photo);
    }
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
