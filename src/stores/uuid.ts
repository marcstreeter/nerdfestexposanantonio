import { rsvpEndpoint } from "@/lib/rsvp-api";

const storageKey = "nerdfest-reservation-id";
const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getReservationId() {
  try {
    localStorage.removeItem("rsvp-storage");
    const previous = localStorage.getItem("unique-storage");
    localStorage.removeItem("unique-storage");
    const current = localStorage.getItem(storageKey);
    if (current && uuidV4.test(current)) return current;
    const legacy = previous ? JSON.parse(previous)?.state?.uuid : undefined;
    if (typeof legacy === "string" && uuidV4.test(legacy)) {
      saveReservationId(legacy);
      return legacy;
    }
  } catch {
    // Signup can still work when local storage is unavailable.
  }
  return null;
}

export function clearReservationStorage() {
  try {
    localStorage.removeItem(storageKey);
    localStorage.removeItem("rsvp-storage");
    localStorage.removeItem("unique-storage");
  } catch {
    // Account deletion can finish when local storage is unavailable.
  }
}

export function saveReservationId(id: string) {
  try {
    localStorage.setItem(storageKey, id);
  } catch {
    // The server still has the submitted signup.
  }
}

export async function reservationExists(
  id: string,
  kind: "attendee" | "volunteer",
  signal?: AbortSignal,
) {
  const response = await fetch(rsvpEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "reservation-exists",
      reservation_id: id,
      kind,
    }),
    signal,
  });
  if (!response.ok) throw new Error("Reservation check failed");
  return (await response.json()) === true;
}
