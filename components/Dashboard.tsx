"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Stats = {
  updatedAt: string;
  totals: Record<string, number>;
  stamps: Record<string, string[]>;
};

const SEEN_KEY = "nam_dash_last_seen";
const REFRESH_MS = 60_000;
const DAYS = 14;

type Tile = { key: string; label: string; stamp?: string; href: string; tone: string; icon: keyof typeof ICONS };

// Each card has its own warm color, so you can find it at a glance.
const TILES: Tile[] = [
  { key: "subscribers", label: "Subscribers", stamp: "subscriber", href: "/admin", tone: "amber", icon: "mail" },
  { key: "notes", label: "Notes on the wall", stamp: "note", href: "/notes", tone: "rose", icon: "note" },
  { key: "replies", label: "Replies", stamp: "reply", href: "/admin#notes", tone: "sage", icon: "reply" },
  { key: "comments", label: "Blog comments", stamp: "comment", href: "/admin#notes", tone: "sky", icon: "chat" },
  { key: "messages", label: "Messages", stamp: "message", href: "/admin#messages", tone: "lilac", icon: "inbox" },
  { key: "members", label: "Members", stamp: "member", href: "/admin#members", tone: "peach", icon: "people" },
];

const ICONS = {
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  note: "M6 4h12v16H6z M9 9h6 M9 13h6 M9 17h3",
  reply: "M10 8 5 12l5 4 M5 12h9a5 5 0 0 1 5 5v1",
  chat: "M4 5h16v10H9l-5 4z",
  inbox: "M4 13l2-8h12l2 8v6H4z M4 13h5l1 2h4l1-2h5",
  people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 19c0-3 3-5 6-5s6 2 6 5 M16 5a3 3 0 0 1 0 6 M18 14c2 .5 3 2 3 5",
  book: "M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z M5 16a4 4 0 0 1 4-4h10",
} as const;

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) || new Date(0).toISOString();
  } catch {
    return new Date(0).toISOString();
  }
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 22) return "Good evening";
  return "Late night";
}

// The last 14 days, oldest first, as local-midnight dates.
function lastDays(n: number): Date[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => new Date(today.getTime() - (n - 1 - i) * 86400000));
}

function perDay(stamps: string[], days: Date[]): number[] {
  const counts = days.map(() => 0);
  const start = days[0].getTime();
  for (const at of stamps) {
    const t = new Date(at);
    t.setHours(0, 0, 0, 0);
    const i = Math.round((t.getTime() - start) / 86400000);
    if (i >= 0 && i < counts.length) counts[i]++;
  }
  return counts;
}

const dayName = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

function Sparkline({ values }: { values: number[] }) {
  const w = 120;
  const h = 28;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - (v / max) * (h - 6)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg className="dash-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${line} L${w} ${h} L0 ${h} Z`} className="dash-spark-fill" />
      <path d={line} className="dash-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function ActivityChart({ days, values }: { days: Date[]; values: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <section className="dash-card dash-chart" aria-label="Activity over the last 14 days">
      <div className="dash-card-head">
        <h2>The last two weeks</h2>
        <p>{total === 0 ? "Quiet so far. New notes, replies and sign-ups will glow here." : `${total} things happened on the site`}</p>
      </div>
      <div className="dash-bars" onMouseLeave={() => setHover(null)}>
        {values.map((v, i) => {
          const isToday = i === values.length - 1;
          return (
            <button
              type="button"
              key={i}
              className={`dash-bar-col${hover === i ? " is-hover" : ""}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={`${dayName(days[i])}: ${v}`}
            >
              {hover === i && (
                <span className="dash-tip">
                  <strong>{v}</strong> {dayName(days[i])}
                </span>
              )}
              <span className="dash-bar-track">
                <span className={`dash-bar${v === 0 ? " is-zero" : ""}${isToday ? " is-today" : ""}`} style={{ height: `${v === 0 ? 0 : Math.max(6, (v / max) * 100)}%` }} />
              </span>
              <span className="dash-bar-day">{isToday ? "Today" : i % 2 === values.length % 2 ? days[i].toLocaleDateString(undefined, { weekday: "narrow" }) : ""}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<string>(new Date(0).toISOString());
  const [hello, setHello] = useState("Hello");
  const [, tick] = useState(0);

  useEffect(() => {
    setSeen(readSeen());
    setHello(greeting());
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/admin/api/stats", { cache: "no-store" });
      if (res.status === 401) {
        window.location.reload(); // shows the sign-in form
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setStats(await res.json());
      setError(null);
    } catch {
      setError("Could not reach the site. Trying again in a minute.");
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, REFRESH_MS);
    const clock = window.setInterval(() => tick((n) => n + 1), 30_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(t);
      window.clearInterval(clock);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const newCount = (stamp?: string) => (stamp && stats ? (stats.stamps[stamp] || []).filter((at) => at > seen).length : 0);
  const totalNew = stats ? Object.values(stats.stamps).flat().filter((at) => at > seen).length : 0;

  const days = useMemo(() => lastDays(DAYS), [stats]);
  const daily = useMemo(() => (stats ? perDay(Object.values(stats.stamps).flat(), days) : days.map(() => 0)), [stats, days]);
  const thisWeek = daily.slice(-7).reduce((a, b) => a + b, 0);

  // Count in the window title and on the app icon, when installed.
  useEffect(() => {
    document.title = totalNew > 0 ? `(${totalNew}) Midnight Dashboard` : "Midnight Dashboard";
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try {
      if (totalNew > 0) nav.setAppBadge?.(totalNew)?.catch(() => {});
      else nav.clearAppBadge?.()?.catch(() => {});
    } catch {
      /* not supported */
    }
  }, [totalNew]);

  const markSeen = () => {
    // Use the site's clock, so a computer clock that runs fast or slow cannot hide new activity.
    const now = stats?.updatedAt ?? new Date().toISOString();
    try {
      localStorage.setItem(SEEN_KEY, now);
    } catch {
      /* ignore */
    }
    setSeen(now);
  };

  return (
    <div className="dash-root">
      <header className="dash-hero">
        <div className="dash-hero-text">
          <p className="dash-title">
            <span className="dash-lamp" aria-hidden="true" /> Not Alone at Midnight
          </p>
          <h1 className="dash-hello">
            {hello}. <span>The light is on.</span>
          </h1>
          <p className="dash-sub">
            {stats
              ? `${totalNew > 0 ? `${totalNew} new since you last looked` : "You're all caught up"} · ${thisWeek} this week · updated ${ago(stats.updatedAt)}`
              : "Loading…"}
          </p>
        </div>
        <div className="dash-actions">
          <a className="dash-btn" href="/" target="_blank" rel="noopener">
            Visit site ↗
          </a>
          <a className="dash-btn" href="/admin" target="_blank" rel="noopener">
            Admin ↗
          </a>
          <button type="button" className="dash-btn" onClick={load}>
            Refresh
          </button>
          <button type="button" className="dash-btn dash-btn--primary" onClick={markSeen} disabled={totalNew === 0}>
            {totalNew > 0 ? `Mark ${totalNew} as seen` : "All caught up"}
          </button>
        </div>
      </header>

      {error && <p className="dash-error">{error}</p>}

      <section className="dash-tiles" aria-label="Totals">
        {TILES.map((t) => {
          const n = newCount(t.stamp);
          const series = stats && t.stamp ? perDay(stats.stamps[t.stamp] || [], days) : null;
          return (
            <a key={t.key} className={`dash-tile tone-${t.tone}${n > 0 ? " has-new" : ""}`} href={t.href}>
              <span className="dash-tile-top">
                <span className="dash-icon">
                  <Icon name={t.icon} />
                </span>
                {n > 0 && <span className="dash-new">+{n} new</span>}
              </span>
              <span className="dash-num">{stats ? stats.totals[t.key] ?? 0 : "–"}</span>
              <span className="dash-label">{t.label}</span>
              {series && <Sparkline values={series} />}
            </a>
          );
        })}
        <a className="dash-tile tone-gold" href="/admin">
          <span className="dash-tile-top">
            <span className="dash-icon">
              <Icon name="book" />
            </span>
          </span>
          <span className="dash-num">{stats ? stats.totals.published : "–"}</span>
          <span className="dash-label">Posts live</span>
          <span className="dash-muted">{stats && stats.totals.drafts > 0 ? `${stats.totals.drafts} in drafts` : "No drafts waiting"}</span>
        </a>
      </section>

      <ActivityChart days={days} values={daily} />
    </div>
  );
}
