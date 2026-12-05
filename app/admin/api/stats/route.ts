import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { listMembers, listMessages, listNotes, listPosts, listSubscribers } from "@/lib/store";

export const dynamic = "force-dynamic";

// Everything the desktop dashboard needs, in one small read. Admin only.
type Item = { kind: string; at: string; text: string; href: string };

function maskEmail(e: string) {
  const [user, domain] = e.split("@");
  if (!domain) return "someone";
  return `${user.slice(0, 1)}•••@${domain}`;
}
function snippet(t: string, n = 70) {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

export async function GET() {
  if (!isAdmin()) return NextResponse.json({ error: "signed-out" }, { status: 401 });

  const [subs, msgs, notes, members, posts] = await Promise.all([
    listSubscribers(),
    listMessages(),
    listNotes({ scope: "all", limit: 1000 }),
    listMembers(),
    listPosts({ includeDrafts: true }),
  ]);

  const activeSubs = subs.filter((s) => !s.unsubscribed_at);
  const wall = notes.filter((n) => !n.post_id && !n.parent_id);
  const replies = notes.filter((n) => n.parent_id);
  const comments = notes.filter((n) => n.post_id);
  const who = (n: (typeof notes)[number]) => (n.show_name && n.username ? n.username : n.username ? `${n.username} (anonymous)` : "Anonymous");
  const postTitle = new Map(posts.map((p) => [p.id, p.title]));

  const items: Item[] = [
    ...activeSubs.map((s) => ({ kind: "subscriber", at: s.created_at, text: `New subscriber ${maskEmail(s.email)}`, href: "/admin" })),
    ...wall.map((n) => ({ kind: "note", at: n.created_at, text: `${who(n)} left a note: “${snippet(n.body)}”`, href: "/admin#notes" })),
    ...replies.map((n) => ({ kind: "reply", at: n.created_at, text: `${who(n)} replied: “${snippet(n.body)}”`, href: "/admin#notes" })),
    ...comments.map((n) => ({
      kind: "comment",
      at: n.created_at,
      text: `${who(n)} commented on “${postTitle.get(n.post_id!) ?? "a post"}”: “${snippet(n.body, 50)}”`,
      href: "/admin#notes",
    })),
    ...msgs.map((m) => ({ kind: "message", at: m.created_at, text: `Message from ${m.name || "someone"}: “${snippet(m.message)}”`, href: "/admin#messages" })),
    ...members.map((m) => ({ kind: "member", at: m.created_at, text: `${m.username} created an account`, href: "/admin#members" })),
    ...posts
      .filter((p) => p.status === "published" && p.published_at)
      .map((p) => ({ kind: "post", at: p.published_at!, text: `You published “${p.title}”`, href: `/blog/${p.slug}` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      totals: {
        subscribers: activeSubs.length,
        notes: wall.filter((n) => n.status === "approved").length,
        replies: replies.filter((n) => n.status === "approved").length,
        comments: comments.filter((n) => n.status === "approved").length,
        messages: msgs.length,
        members: members.length,
        published: posts.filter((p) => p.status === "published").length,
        drafts: posts.filter((p) => p.status !== "published").length,
        held: notes.filter((n) => n.status === "pending").length,
        reported: notes.filter((n) => n.status === "hidden" && n.reports >= 2).length,
      },
      // timestamps per kind, so the dashboard can count what is new since you last looked
      stamps: items.reduce<Record<string, string[]>>((acc, i) => ((acc[i.kind] ||= []).push(i.at), acc), {}),
      recent: items.slice(0, 15),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
