import type { APIRoute } from "astro";
import { event } from "@components/review-b/content";

function calendarTimestamp(date: string) {
  return new Date(date).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

export const GET: APIRoute = () => {
  const location = `${event.address}, ${event.city}`.replaceAll(",", "\\,");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nerd Fest + Expo//Event Calendar//EN",
    "BEGIN:VEVENT",
    "UID:nerd-fest-expo-2027@nerdfestexpo.com",
    `DTSTAMP:${calendarTimestamp(new Date().toISOString())}`,
    `DTSTART:${calendarTimestamp(event.start)}`,
    `DTEND:${calendarTimestamp(event.end)}`,
    "SUMMARY:Nerd Fest + Expo",
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];

  return new Response(lines.join("\r\n"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8" },
  });
};
