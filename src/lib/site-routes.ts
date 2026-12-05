export const siteBase = import.meta.env.BASE_URL.replace(/\/$/, "");

export const legacyReviewBRoutes = {
  "": "/",
  events: "/events/",
  about: "/about/",
  signup: "/volunteer/",
  "volunteer/account": "/volunteer/account/",
} as const;
