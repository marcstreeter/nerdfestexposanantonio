import { useEffect, useState } from "react";
import {
  adminRequest,
  adminSession,
  showAdminNotFound,
} from "@/lib/volunteer-admin";

type Activity = {
  today: string;
  rows: { day: string; page: string; views: number }[];
};

const pages = [
  ["all", "All pages"],
  ["home", "Home"],
  ["events", "Events"],
  ["about", "About"],
  ["volunteer", "Volunteer"],
];

const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function AdminPageActivity() {
  const [activity, setActivity] = useState<Activity>();
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState("all");

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const user = await adminSession();
        if (request.signal.aborted) return;
        if (!user) return showAdminNotFound();
        const response = await adminRequest(
          user,
          "page-activity",
          {},
          request.signal,
        );
        if (response.status === 401 || response.status === 403) return;
        if (!response.ok) throw new Error("Page activity unavailable");
        const data = await response.json();
        if (!request.signal.aborted) setActivity(data);
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => request.abort();
  }, []);

  if (failed)
    return <p role="alert">Page activity is temporarily unavailable.</p>;
  if (!activity) return <p role="status">Loading page activity…</p>;

  const counts = new Map<string, number>();
  for (const row of activity.rows) {
    if (page === "all" || row.page === page) {
      counts.set(row.day, (counts.get(row.day) ?? 0) + row.views);
    }
  }
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(`${activity.today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 29 + index);
    const key = date.toISOString().slice(0, 10);
    return { key, label: dateLabel.format(date), views: counts.get(key) ?? 0 };
  });
  const max = Math.max(
    4,
    Math.ceil(Math.max(...days.map(({ views }) => views)) / 4) * 4,
  );
  const points = days.map(({ views }, index) => ({
    x: 66 + (index / 29) * 588,
    y: 224 - (views / max) * 200,
  }));
  const line = points.reduce((path, point, index) => {
    const previous = points[index - 1];
    if (!previous) return `M ${point.x} ${point.y}`;
    const middle = (previous.x + point.x) / 2;
    return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, "");

  return (
    <div className="grid gap-4 rounded-lg border border-current/25 bg-[var(--surface)] p-4">
      <p>
        Daily page views for the last 30 days in Central time. Today is partial.
        Counts start when tracking went live.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="activity-page">Page</label>
        <select
          id="activity-page"
          className="rounded border px-2 py-1"
          value={page}
          onChange={(event) => setPage(event.target.value)}
        >
          {pages.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <svg
        viewBox="0 0 700 260"
        className="w-full"
        role="img"
        aria-label="Daily page views. Exact counts are available below."
      >
        {[0, 1, 2, 3, 4].map((tick) => {
          const y = 224 - tick * 50;
          return (
            <g key={tick}>
              <line
                x1="66"
                x2="654"
                y1={y}
                y2={y}
                stroke="currentColor"
                opacity=".25"
              />
              <text
                x="58"
                y={y + 4}
                textAnchor="end"
                fill="currentColor"
                fontSize="15"
              >
                {(tick * max) / 4}
              </text>
            </g>
          );
        })}
        {[0, 7, 14, 21, 29].map((index) => (
          <text
            key={index}
            x={points[index].x}
            y="248"
            textAnchor="middle"
            fill="currentColor"
            fontSize="15"
          >
            {days[index].label}
          </text>
        ))}
        <path
          d={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <details>
        <summary>Daily counts</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Page views</th>
            </tr>
          </thead>
          <tbody>
            {days.map(({ key, label, views }) => (
              <tr key={key}>
                <th scope="row">
                  <time dateTime={key}>{label}</time>
                </th>
                <td>{views.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
