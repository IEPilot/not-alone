"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INTRO_DONE_EVENT } from "@/lib/intro";

// Cinematic opening on the home page:
// "You're not the only one awake." drifts across a dark screen and pauses at the center,
// then "Not Alone at Midnight" rises out of the shadow, and the site fades in.
//
// The overlay is always in the markup but hidden by CSS. A tiny script in <head> (INTRO_SCRIPT in lib/intro.ts)
// adds `intro-on` to <html> before the first paint, only when:
//   - the visitor is on the home page,
//   - they haven't asked their device to reduce motion.
// It plays on every visit (every full page load of the home page, reloads included). Clicking "Home"
// from inside the site doesn't replay it, so people browsing aren't stopped every time.

const PLAY_MS = 9300; // when the fade-out begins
const FADE_MS = 1200;

export default function SiteIntro() {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    setLeaving(true);
    window.setTimeout(() => {
      document.documentElement.classList.remove("intro-on");
      setLeaving(false);
      (window as unknown as { __namIntroDone?: boolean }).__namIntroDone = true;
      window.dispatchEvent(new Event(INTRO_DONE_EVENT));
    }, FADE_MS);
  }, []);

  useEffect(() => {
    if (!document.documentElement.classList.contains("intro-on")) return;
    const t = window.setTimeout(finish, PLAY_MS);
    const onKey = () => finish();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [finish]);

  return (
    <div className={`site-intro${leaving ? " is-leaving" : ""}`} onClick={finish}>
      <span className="intro-bar intro-bar--top" aria-hidden="true" />
      <span className="intro-bar intro-bar--bottom" aria-hidden="true" />
      <span className="intro-glow" aria-hidden="true" />
      <div className="intro-crawl" aria-hidden="true">
        <span>You&rsquo;re not the only one awake.</span>
      </div>
      <p className="intro-title" aria-hidden="true">
        <span className="intro-title-main">not alone</span>
        <span className="intro-title-sub">at midnight</span>
      </p>
      <button
        type="button"
        className="intro-skip"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
      >
        Skip intro ›
      </button>
    </div>
  );
}

/** Resolves right away if no intro is playing; otherwise once it has finished. */
export function afterIntro(cb: () => void): () => void {
  const playing =
    document.documentElement.classList.contains("intro-on") &&
    !(window as unknown as { __namIntroDone?: boolean }).__namIntroDone;
  if (!playing) {
    cb();
    return () => {};
  }
  window.addEventListener(INTRO_DONE_EVENT, cb, { once: true });
  return () => window.removeEventListener(INTRO_DONE_EVENT, cb);
}
