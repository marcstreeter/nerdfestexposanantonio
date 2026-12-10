import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/shadcn/chart";
import {
  adminRequest,
  adminSession,
  showAdminNotFound,
} from "@/lib/volunteer-admin";

const chartConfig = {
  home: { label: "Home", color: "#5c2b80" },
  events: { label: "Events", color: "#005c73" },
  about: { label: "About", color: "#a32250" },
  volunteer: { label: "Volunteer", color: "#32632e" },
} satisfies ChartConfig;

type Page = keyof typeof chartConfig;
type PageFilter = Page | "all";
type Activity = {
  today: string;
  rows: { day: string; page: Page; views: number }[];
};

const pages = Object.keys(chartConfig) as Page[];

const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function AdminPageActivity() {
  const [activity, setActivity] = useState<Activity>();
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState<PageFilter>("all");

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

  const visiblePages = page === "all" ? pages : [page];
  const counts = new Map(
    activity.rows.map(({ day, page, views }) => [`${day}/${page}`, views]),
  );
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(`${activity.today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 29 + index);
    const key = date.toISOString().slice(0, 10);
    const values = {
      home: counts.get(`${key}/home`) ?? 0,
      events: counts.get(`${key}/events`) ?? 0,
      about: counts.get(`${key}/about`) ?? 0,
      volunteer: counts.get(`${key}/volunteer`) ?? 0,
    };
    return {
      key,
      label: dateLabel.format(date),
      views: visiblePages.reduce((total, name) => total + values[name], 0),
      ...values,
    };
  });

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
          onChange={(event) => setPage(event.target.value as PageFilter)}
        >
          <option value="all">All pages</option>
          {pages.map((name) => (
            <option key={name} value={name}>
              {chartConfig[name].label}
            </option>
          ))}
        </select>
      </div>
      <ChartContainer config={chartConfig} className="h-64 w-full min-w-0">
        <LineChart
          accessibilityLayer
          aria-label="Daily page views"
          data={days}
          margin={{ left: 8, right: 16 }}
        >
          <CartesianGrid vertical={false} stroke="currentColor" opacity={0.2} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tickMargin={10}
            minTickGap={32}
            interval="preserveStartEnd"
            padding={{ left: 12, right: 12 }}
            tick={{ fill: "currentColor" }}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
            width="auto"
            tick={{ fill: "currentColor" }}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent className="bg-[var(--surface)] text-[var(--text)]" />
            }
          />
          {page === "all" && (
            <ChartLegend
              content={<ChartLegendContent className="flex-wrap" />}
            />
          )}
          {visiblePages.map((name) => (
            <Line
              key={name}
              name={chartConfig[name].label}
              dataKey={name}
              type="monotone"
              stroke={`var(--color-${name})`}
              strokeWidth={3}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <details>
        <summary>Daily counts</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">
                {page === "all" ? "Total page views" : "Page views"}
              </th>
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
