"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// "Before anything else": a short note that rises into view a few moments after someone arrives.
// Shown once per visit (per browser tab session), never on the admin pages.
const SEEN_KEY = "nam_welcome_seen";
const DELAY_MS = 2500;

export default function WelcomeNote({ author }: { author: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (pathname?.startsWith("/admin")) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      /* storage blocked: just show it */
    }
    if (seen) return;
    const t = window.setTimeout(() => {
      lastFocus.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* ignore */
      }
    }, DELAY_MS);
    return () => window.clearTimeout(t);
    // Only on first arrival, not on every page change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    setLeaving(true);
    window.setTimeout(() => {
      setOpen(false);
      setLeaving(false);
      lastFocus.current?.focus?.();
    }, 350);
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;

  return (
    <div className={`welcome-backdrop${leaving ? " is-leaving" : ""}`} onClick={close}>
      <div
        className="welcome-note"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="welcome-close" aria-label="Close" onClick={close}>
          ×
        </button>
        <p className="welcome-eyebrow">Before anything else</p>
        <h2 id="welcome-title">If you found your way here tonight, I am glad.</h2>
        <p>
          Maybe someone you love is gone. Maybe the house is quiet in a way it never used to be. Maybe your mind will not
          stop, or the holidays are pressing on a place that is already sore.
        </p>
        <p>
          I will not offer you quick fixes or bright slogans. What I can offer is company: honest words written for the
          hours when the world goes still, and a steady reminder that other lights are on, too.
        </p>
        <div className="welcome-foot">
          <span className="welcome-sign">{author}</span>
          <button ref={closeRef} type="button" className="btn" onClick={close}>
            Come in
          </button>
        </div>
      </div>
    </div>
  );
}
