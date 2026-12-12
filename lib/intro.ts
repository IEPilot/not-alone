// Shared by the layout (server) and SiteIntro/WelcomeNote (client). Plain module: no "use client".

// Runs in <head> before first paint. See components/SiteIntro.tsx.
export const INTRO_SCRIPT = `try{var d=document.documentElement;if(location.pathname==="/"&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.classList.add("intro-on")}}catch(e){}`;
export const INTRO_DONE_EVENT = "nam:intro-done";
