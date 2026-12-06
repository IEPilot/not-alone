"use client";

import Link from "next/link";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { crisis } from "@/lib/site";

// A private journal. Everything is kept in this browser's own storage and never sent anywhere.

type Entry = {
  id: string;
  date: string; // ISO time the page was written
  thought: string;
  feeling: string;
  intensity: number; // 1 to 10, or 0 when the slider was left alone
  trigger: string;
  action: string;
};

type Tab = "tonight" | "pages" | "looking-back";

const STORAGE_KEY = "nam-journal-v1";

const TABS: { id: Tab; label: string }[] = [
  { id: "tonight", label: "Tonight" },
  { id: "pages", label: "Past pages" },
  { id: "looking-back", label: "Looking back" },
];

function isEntry(x: unknown): x is Entry {
  if (!x || typeof x !== "object") return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.date === "string" &&
    typeof e.thought === "string" &&
    typeof e.feeling === "string" &&
    typeof e.intensity === "number" &&
    typeof e.trigger === "string" &&
    typeof e.action === "string"
  );
}

function readEntries(): Entry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function writeEntries(list: Entry[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function pageDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function normalise(s: string) {
  return s.trim().toLowerCase().replace(/[.!?\s]+$/, "");
}

export default function JournalApp() {
  const [tab, setTab] = useState<Tab>("tonight");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);

  const [thought, setThought] = useState("");
  const [feeling, setFeeling] = useState("");
  const [intensity, setIntensity] = useState(5);
  const [rated, setRated] = useState(false);
  const [trigger, setTrigger] = useState("");
  const [action, setAction] = useState("");
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLOListElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setEntries(readEntries());
    setReady(true);
  }, []);

  function selectTab(next: Tab) {
    setTab(next);
    setStatus(null);
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = TABS.length - 1;
    if (n < 0) return;
    e.preventDefault();
    selectTab(TABS[n].id);
    tabRefs.current[n]?.focus();
  }

  // Gentle fade-and-rise for whatever is below the fold, using the site's own reveal styles.
  useEffect(() => {
    if (!ready) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (items) => {
        items.forEach((it) => {
          if (it.isIntersecting) {
            it.target.classList.add("is-in");
            io.unobserve(it.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]")).forEach((el, i) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) {
        el.classList.add("is-in");
        return;
      }
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", `${(i % 4) * 70}ms`);
      io.observe(el);
    });
    return () => io.disconnect();
  }, [tab, ready, entries.length]);

  // The thread beside the four steps fills with light as you read down them.
  useEffect(() => {
    const el = threadRef.current;
    if (tab !== "tonight" || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = el.getBoundingClientRect();
      const p = (window.innerHeight * 0.6 - r.top) / Math.max(r.height, 1);
      el.style.setProperty("--fill", String(Math.min(1, Math.max(0, p))));
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [tab]);

  function onSave(e: FormEvent) {
    e.preventDefault();
    const entry: Entry = {
      id: newId(),
      date: new Date().toISOString(),
      thought: thought.trim(),
      feeling: feeling.trim(),
      intensity: rated ? intensity : 0,
      trigger: trigger.trim(),
      action: action.trim(),
    };
    if (!entry.thought && !entry.feeling && !entry.trigger && !entry.action) {
      setStatus({ kind: "error", text: "Write a line or two first. Even one word counts." });
      return;
    }
    // Read again just before saving, in case this journal is open in another tab.
    const next = [entry, ...readEntries()];
    if (!writeEntries(next)) {
      setStatus({
        kind: "error",
        text: "Your browser would not let this page be saved. Private windows and some privacy settings block it. Your words are still here if you want to copy them.",
      });
      return;
    }
    setEntries(next);
    setThought("");
    setFeeling("");
    setIntensity(5);
    setRated(false);
    setTrigger("");
    setAction("");
    setStatus({ kind: "ok", text: "Saved. This page is kept on this device only." });
  }

  function deleteOne(id: string) {
    if (!window.confirm("Delete this page? This cannot be undone.")) return;
    const next = readEntries().filter((e) => e.id !== id);
    if (writeEntries(next)) setEntries(next);
  }

  function deleteAll() {
    if (!window.confirm("Delete every page in this journal? This cannot be undone.")) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nothing more to do */
    }
    setEntries([]);
  }

  function downloadCopy() {
    const blob = new Blob([JSON.stringify(readEntries(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "not-alone-journal.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const looking = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = entries.filter((e) => new Date(e.date).getTime() >= cutoff);
    const tally = (pick: (e: Entry) => string) => {
      const counts = new Map<string, number>();
      recent.forEach((e) => {
        const key = normalise(pick(e));
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      });
      return Array.from(counts.entries())
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1]);
    };
    return { count: recent.length, feelings: tally((e) => e.feeling), triggers: tally((e) => e.trigger) };
  }, [entries]);

  const support = crisis.lines[0];

  return (
    <div ref={rootRef} className="journal">
      <div className="filters journal-tabs" role="tablist" aria-label="Journal">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`journal-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`journal-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            className="chip"
            onClick={() => selectTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "tonight" && (
        <div role="tabpanel" id="journal-panel-tonight" aria-labelledby="journal-tab-tonight">
          <form onSubmit={onSave} noValidate>
            <ol className="journal-thread" ref={threadRef}>
              <li className="journal-step" data-reveal data-filled={thought.trim() ? "true" : "false"}>
                <label className="journal-q" htmlFor="j-thought">
                  What is loudest in your head right now?
                </label>
                <p className="journal-hint" id="j-thought-hint">
                  Write for about a minute, just as it comes. No one is grading this.
                </p>
                <textarea
                  id="j-thought"
                  value={thought}
                  onChange={(e) => setThought(e.target.value)}
                  aria-describedby="j-thought-hint"
                  maxLength={5000}
                  rows={5}
                  placeholder="I keep thinking…"
                />
              </li>

              <li className="journal-step" data-reveal data-filled={feeling.trim() ? "true" : "false"}>
                <label className="journal-q" htmlFor="j-feeling">
                  What is the feeling underneath it?
                </label>
                <p className="journal-hint" id="j-feeling-hint">
                  One word is enough. Then, if you like, say how strong it is.
                </p>
                <input
                  id="j-feeling"
                  type="text"
                  value={feeling}
                  onChange={(e) => setFeeling(e.target.value)}
                  aria-describedby="j-feeling-hint"
                  maxLength={80}
                  placeholder="Anxious, empty, relieved, restless…"
                />
                <div className="journal-intensity" data-rated={rated ? "true" : "false"}>
                  <input
                    id="j-intensity"
                    type="range"
                    min={1}
                    max={10}
                    value={intensity}
                    onChange={(e) => {
                      setIntensity(Number(e.target.value));
                      setRated(true);
                    }}
                    aria-label="How strong is the feeling, from 1 to 10"
                  />
                  <span className="journal-intensity-val" aria-hidden="true">
                    {rated ? `${intensity} / 10` : "not rated"}
                  </span>
                </div>
                <div className="journal-scale" aria-hidden="true">
                  <span>a little</span>
                  <span>a lot</span>
                </div>
              </li>

              <li className="journal-step" data-reveal data-filled={trigger.trim() ? "true" : "false"}>
                <label className="journal-q" htmlFor="j-trigger">
                  What set it off?
                </label>
                <p className="journal-hint" id="j-trigger-hint">
                  Try to name the actual moment, not the general mood. “The email at 3pm” says more than “work.”
                </p>
                <input
                  id="j-trigger"
                  type="text"
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value)}
                  aria-describedby="j-trigger-hint"
                  maxLength={300}
                  placeholder="The moment it started was…"
                />
              </li>

              <li className="journal-step" data-reveal data-filled={action.trim() ? "true" : "false"}>
                <label className="journal-q" htmlFor="j-action">
                  One small thing that might help tonight
                </label>
                <p className="journal-hint" id="j-action-hint">
                  Something kind to the person you want to be, not just to how you feel right now. Small is good.
                </p>
                <input
                  id="j-action"
                  type="text"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  aria-describedby="j-action-hint"
                  maxLength={300}
                  placeholder="Instead of…, I will…"
                />
              </li>
            </ol>

            <div className="journal-actions">
              <button type="submit" className="btn">
                Save this page
              </button>
            </div>
            <div className="status" role="status" aria-live="polite" data-kind={status?.kind}>
              {status?.text}
            </div>
          </form>
        </div>
      )}

      {tab === "pages" && (
        <div role="tabpanel" id="journal-panel-pages" aria-labelledby="journal-tab-pages">
          {!ready ? null : entries.length === 0 ? (
            <p className="muted journal-empty">
              Nothing here yet. When you save your first page, it will be kept here, on this device only.
            </p>
          ) : (
            <>
              <div className="journal-bar">
                <p className="muted">
                  {entries.length} {entries.length === 1 ? "page" : "pages"}, newest first.
                </p>
                <div className="journal-bar-actions">
                  <button type="button" className="btn btn--ghost btn--small" onClick={downloadCopy}>
                    Download a copy
                  </button>
                  <button type="button" className="btn btn--danger btn--small" onClick={deleteAll}>
                    Delete everything
                  </button>
                </div>
              </div>
              <ul className="notes-wall journal-wall">
                {entries.map((e) => (
                  <li key={e.id} className="note journal-page" data-reveal>
                    <p className="journal-date">{pageDate(e.date)}</p>
                    <dl>
                      {e.thought && (
                        <>
                          <dt>Thought</dt>
                          <dd>{e.thought}</dd>
                        </>
                      )}
                      {e.feeling && (
                        <>
                          <dt>Feeling</dt>
                          <dd>
                            {e.feeling}
                            {e.intensity > 0 ? ` (${e.intensity}/10)` : ""}
                          </dd>
                        </>
                      )}
                      {e.trigger && (
                        <>
                          <dt>Set off by</dt>
                          <dd>{e.trigger}</dd>
                        </>
                      )}
                      {e.action && (
                        <>
                          <dt>One small thing</dt>
                          <dd>{e.action}</dd>
                        </>
                      )}
                    </dl>
                    <button type="button" className="link-button" onClick={() => deleteOne(e.id)}>
                      Delete this page
                    </button>
                  </li>
                ))}
              </ul>
              <p className="form-note">
                These pages live only in this browser. Anyone who uses this browser on this device could open them, so
                delete anything you would rather not leave behind.
              </p>
            </>
          )}
        </div>
      )}

      {tab === "looking-back" && (
        <div role="tabpanel" id="journal-panel-looking-back" aria-labelledby="journal-tab-looking-back">
          <h2>What keeps coming back</h2>
          <p className="muted">Anything that showed up twice or more in the last seven days. A one-off is just a night. A repeat is worth noticing.</p>
          {!ready ? null : looking.count === 0 ? (
            <p className="journal-empty">Nothing from the past seven days yet. Write a page and come back.</p>
          ) : looking.feelings.length === 0 && looking.triggers.length === 0 ? (
            <p className="journal-empty">
              Nothing has repeated this week so far. Write a few more pages and anything that keeps returning will show up
              here.
            </p>
          ) : (
            <>
              {looking.feelings.length > 0 && (
                <div data-reveal>
                  <h3>Feelings that returned</h3>
                  <ul className="journal-repeats">
                    {looking.feelings.map(([label, n]) => (
                      <li key={label}>
                        <span className="journal-repeat-label">{label}</span>
                        <span className="journal-repeat-n">{n} times</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {looking.triggers.length > 0 && (
                <div data-reveal>
                  <h3>Moments that set things off</h3>
                  <ul className="journal-repeats">
                    {looking.triggers.map(([label, n]) => (
                      <li key={label}>
                        <span className="journal-repeat-label">{label}</span>
                        <span className="journal-repeat-n">{n} times</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <aside className="notice notice--crisis journal-support" aria-label="If tonight is more than a hard night">
        <strong>If tonight is more than a hard night.</strong> If you might act on thoughts of ending your life, or you
        are in danger, please reach out now. <strong>{support.label}</strong>: {support.detail}. More places to turn
        are on the <Link href="/resources">Resources page</Link>.
      </aside>
    </div>
  );
}
