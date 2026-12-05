"use client";

import { useCallback, useEffect, useState } from "react";

type Item = { kind: string; at: string; text: string; href: string };
type Stats = {
  updatedAt: string;
  totals: Record<string, number>;
  stamps: Record<string, string[]>;
  recent: Item[];
};

const SEEN_KEY = "nam_dash_last_seen";
const REFRESH_MS = 60_000;

const TILES: { key: string; label: string; stamp?: string; href: string }[] = [
  { key: "subscribers", label: "Subscribers", stamp: "subscriber", href: "/admin" },
  { key: "notes", label: "Notes on the wall", stamp: "note", href: "/notes" },
  { key: "replies", label: "Replies", stamp: "reply", href: "/admin#notes" },
  { key: "comments", label: "Blog comments", stamp: "comment", href: "/admin#notes" },
  { key: "messages", label: "Messages", stamp: "message", href: "/admin#messages" },
  { key: "members", label: "Members", stamp: "member", href: "/admin#members" },
];

const ICON: Record<string, string> = {
  subscriber: "✉",
  note: "✎",
  reply: "↩",
  comment: "💬",
  message: "✉",
  member: "☺",
  post: "★",
};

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

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<string>(new Date(0).toISOString());
  const [, tick] = useState(0);

  useEffect(() => setSeen(readSeen()), []);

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
  const attention = stats ? (stats.totals.held || 0) + (stats.totals.reported || 0) : 0;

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
      <header className="dash-head">
        <div>
          <p className="dash-title">
            <span className="dash-lamp" aria-hidden="true" /> Not Alone at Midnight
          </p>
          <p className="dash-sub">
            {stats ? `Updated ${ago(stats.updatedAt)} · refreshes every minute` : "Loading…"}
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="dash-btn" onClick={load}>
            Refresh
          </button>
          <button type="button" className="dash-btn dash-btn--primary" onClick={markSeen} disabled={totalNew === 0}>
            {totalNew > 0 ? `Mark ${totalNew} as seen` : "All caught up"}
          </button>
        </div>
      </header>

      {error && <p className="dash-error">{error}</p>}

      {attention > 0 && (
        <a className="dash-alert" href="/admin#notes">
          {stats!.totals.held > 0 && `${stats!.totals.held} held for crisis words`}
          {stats!.totals.held > 0 && stats!.totals.reported > 0 && " · "}
          {stats!.totals.reported > 0 && `${stats!.totals.reported} taken down by reports`}
          {" — take a look →"}
        </a>
      )}

      <section className="dash-tiles" aria-label="Totals">
        {TILES.map((t) => {
          const n = newCount(t.stamp);
          return (
            <a key={t.key} className={`dash-tile${n > 0 ? " has-new" : ""}`} href={t.href}>
              <span className="dash-num">{stats ? stats.totals[t.key] ?? 0 : "–"}</span>
              <span className="dash-label">{t.label}</span>
              {n > 0 && <span className="dash-new">+{n} new</span>}
            </a>
          );
        })}
        <a className="dash-tile" href="/admin">
          <span className="dash-num">{stats ? stats.totals.published : "–"}</span>
          <span className="dash-label">Posts live</span>
          {stats && stats.totals.drafts > 0 && <span className="dash-muted">{stats.totals.drafts} in drafts</span>}
        </a>
      </section>

      <section className="dash-feed" aria-label="Latest activity">
        <h2>Latest</h2>
        {stats && stats.recent.length === 0 && <p className="dash-muted">Nothing yet. It will show up here.</p>}
        <ul>
          {stats?.recent.map((i, idx) => (
            <li key={idx} className={i.at > seen ? "is-new" : ""}>
              <a href={i.href}>
                <span className="dash-icon" aria-hidden="true">
                  {ICON[i.kind] || "•"}
                </span>
                <span className="dash-text">{i.text}</span>
                <span className="dash-when">{ago(i.at)}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="dash-foot">
        <a href="/admin">Open admin</a> · <a href="/">View site</a>
      </footer>
    </div>
  );
}
