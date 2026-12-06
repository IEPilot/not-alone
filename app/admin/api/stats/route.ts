import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { listMembers, listMessages, listNotes, listPosts, listSubscribers } from "@/lib/store";

export const dynamic = "force-dynamic";

// Everything the desktop dashboard needs, in one small read. Admin only.
type Stamp = { kind: string; at: string };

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

  const items: Stamp[] = [
    ...activeSubs.map((s) => ({ kind: "subscriber", at: s.created_at })),
    ...wall.map((n) => ({ kind: "note", at: n.created_at })),
    ...replies.map((n) => ({ kind: "reply", at: n.created_at })),
    ...comments.map((n) => ({ kind: "comment", at: n.created_at })),
    ...msgs.map((m) => ({ kind: "message", at: m.created_at })),
    ...members.map((m) => ({ kind: "member", at: m.created_at })),
  ];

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
      },
      // timestamps per kind, so the dashboard can count what is new since you last looked
      stamps: items.reduce<Record<string, string[]>>((acc, i) => ((acc[i.kind] ||= []).push(i.at), acc), {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
