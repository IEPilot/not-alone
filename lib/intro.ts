// Shared by the layout (server) and SiteIntro/WelcomeNote (client). Plain module: no "use client".

// Runs in <head> before first paint. See components/SiteIntro.tsx.
export const INTRO_SCRIPT = `try{var d=document.documentElement;if(location.pathname==="/"&&!sessionStorage.getItem("nam-intro")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.classList.add("intro-on");sessionStorage.setItem("nam-intro","1")}}catch(e){}`;
export const INTRO_DONE_EVENT = "nam:intro-done";
