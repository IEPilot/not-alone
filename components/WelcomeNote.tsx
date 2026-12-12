"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { afterIntro } from "@/components/SiteIntro";

// "Before anything else": a short note that rises into view a few moments after someone lands on the home page.
// Shown every time the home page is opened. Not shown on any other page.
const DELAY_MS = 2500;

export default function WelcomeNote({ author }: { author: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (pathname !== "/") {
      setOpen(false); // leaving the home page closes it
      return;
    }
    // If the cinematic opening is playing, start the countdown once it has finished.
    let t = 0;
    const stop = afterIntro(() => {
      t = window.setTimeout(() => {
        lastFocus.current = document.activeElement as HTMLElement | null;
        setOpen(true);
      }, DELAY_MS);
    });
    return () => {
      stop();
      window.clearTimeout(t);
    };
  }, [pathname]);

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
