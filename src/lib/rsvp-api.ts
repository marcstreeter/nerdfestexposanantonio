export const rsvpEndpoint =
  import.meta.env.PUBLIC_RSVP_ENDPOINT ||
  "https://bivqb6ix45.execute-api.us-west-2.amazonaws.com/nerdfest-satx-rsvp";

export const eventAlertsEndpoint =
  import.meta.env.PUBLIC_EVENT_ALERTS_ENDPOINT || rsvpEndpoint;

export async function hasSavedVolunteerSignup(browserUuid: string) {
  try {
    const response = await fetch(rsvpEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "volunteer-signup-status",
        browser_uuid: browserUuid,
      }),
      signal: AbortSignal.timeout(4000),
    });
    return response.ok && (await response.json()).registered === true;
  } catch {
    // A status lookup failure should leave the form available.
    return false;
  }
}
