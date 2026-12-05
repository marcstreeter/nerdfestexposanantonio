import type { User } from "oidc-client-ts";
import {
  createVolunteerSession,
  volunteerAccountsEnabled,
} from "@/lib/volunteer-auth";

const links = document.querySelectorAll<HTMLAnchorElement>(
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

  for (const link of links) {
    link.hidden = !profile;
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

if (volunteerAccountsEnabled && links.length) {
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
