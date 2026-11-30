import "server-only";
import { site } from "@/lib/site";

// Optional email via Resend. If RESEND_API_KEY is not set, these quietly do nothing,
// so the site still works without any email service.

async function send(payload: { to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
      }),
    });
    return res.ok;
  } catch {
    // Email is a courtesy. Never let it break the signup.
    return false;
  }
}

export async function sendWelcome(email: string, token: string) {
  const unsub = `${site.url}/unsubscribe/${token}`;
  const text = `Hello, and welcome.

I am glad you are here. This is a quiet list. You will hear from me now and then with a reflection, news about the book, or a small light for a hard night. No pressure, no countdowns.

If tonight is heavy: you are not alone in the hour. If you are in crisis, call or text 988 (United States).

Leave the list any time: ${unsub}

${site.author}
${site.name}`;
  const html = `<div style="background:#111316;padding:32px 16px;font-family:Georgia,serif;">
  <div style="max-width:520px;margin:0 auto;color:#d6dade;line-height:1.8;font-size:16px;">
    <p style="font-family:monospace;color:#e5a850;letter-spacing:.12em;font-size:12px;text-transform:uppercase;">${site.name}</p>
    <p>Hello, and welcome.</p>
    <p>I am glad you are here. This is a quiet list. You will hear from me now and then with a reflection, news about the book, or a small light for a hard night. No pressure, no countdowns.</p>
    <p>If tonight is heavy: you are not alone in the hour. If you are in crisis, call or text <strong>988</strong> (United States).</p>
    <p style="color:#9aa3ad;font-size:13px;">Leave the list any time: <a style="color:#e5a850;" href="${unsub}">unsubscribe</a></p>
    <p>${site.author}</p>
  </div>
</div>`;
  // Replies go to Brian's inbox; the sending address cannot receive mail.
  await send({ to: email, subject: `Welcome to ${site.name}`, html, text, replyTo: process.env.CONTACT_TO_EMAIL || undefined });
}

export async function notifyContact(m: { name: string; email: string; message: string }) {
  const to = process.env.CONTACT_TO_EMAIL;
  if (!to) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  await send({
    to,
    subject: `New message from ${m.name || "a reader"}`,
    text: `From: ${m.name || "(no name)"} <${m.email || "no email"}>\n\n${m.message}`,
    html: `<p><strong>From:</strong> ${esc(m.name || "(no name)")} ${esc(m.email)}</p><p style="white-space:pre-wrap">${esc(m.message)}</p>`,
    replyTo: m.email || undefined,
  });
}

// Lets Brian know when the safety check holds back a note, reply, or comment because it sounds like a crisis.
// Held words never appear on the site, so without this nobody would see them.
export async function notifyHeldNote(n: { kind: "note" | "reply" | "comment"; username: string; body: string }) {
  const to = process.env.CONTACT_TO_EMAIL;
  if (!to) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  const admin = `${site.url}/admin#notes`;
  await send({
    to,
    subject: `A ${n.kind} was held back on ${site.name}`,
    text: `The safety check held back a ${n.kind} from ${n.username} because it may mean they are in crisis. They were shown the 988 and crisis text line numbers.\n\nWhat they wrote:\n${n.body}\n\nReview it in admin: ${admin}`,
    html: `<p>The safety check held back a ${n.kind} from <strong>${esc(n.username)}</strong> because it may mean they are in crisis. They were shown the 988 and crisis text line numbers.</p><p><strong>What they wrote:</strong></p><p style="white-space:pre-wrap">${esc(n.body)}</p><p><a href="${admin}">Review it in admin</a></p>`,
  });
}

// Sends a buyer their private download link. Returns true only when Resend accepted the email,
// so the Stripe webhook can ask Stripe to try again if it did not.
export async function sendBookDelivery(email: string, token: string): Promise<boolean> {
  const link = `${site.url}/book/download?t=${encodeURIComponent(token)}`;
  const text = `Thank you for getting ${site.name}.

Your copy is ready. This is your own private link, so please keep it to yourself:

${link}

If the link ever stops working, just reply to this email and I will send you a fresh copy.

If tonight is heavy: you are not alone in the hour. If you are in crisis, call or text 988 (United States).

${site.author}
${site.name}`;
  const html = `<div style="background:#111316;padding:32px 16px;font-family:Georgia,serif;">
  <div style="max-width:520px;margin:0 auto;color:#d6dade;line-height:1.8;font-size:16px;">
    <p style="font-family:monospace;color:#e5a850;letter-spacing:.12em;font-size:12px;text-transform:uppercase;">${site.name}</p>
    <p>Thank you for getting <em>${site.name}</em>.</p>
    <p>Your copy is ready. This is your own private link, so please keep it to yourself.</p>
    <p><a style="display:inline-block;background:#e5a850;color:#111316;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:bold;" href="${link}">Download the book (PDF)</a></p>
    <p style="color:#9aa3ad;font-size:13px;">If the button does not work, copy this address into your browser:<br>${link}</p>
    <p>If the link ever stops working, just reply to this email and I will send you a fresh copy.</p>
    <p>If tonight is heavy: you are not alone in the hour. If you are in crisis, call or text <strong>988</strong> (United States).</p>
    <p>${site.author}</p>
  </div>
</div>`;
  return send({ to: email, subject: `Your copy of ${site.name}`, html, text, replyTo: process.env.CONTACT_TO_EMAIL || undefined });
}
