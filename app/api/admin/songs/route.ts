import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prepareSongUpload, saveLocalSong, SONG_MAX_BYTES } from "@/lib/store";
import { slugify } from "@/lib/markdown";

export const dynamic = "force-dynamic";

const EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
const SAFE_NAME = /^\d{8,}-[a-z0-9-]{1,80}\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/;

// Step 1: the editor asks where to send a song file.
export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Please sign in to admin again." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "");
  const size = Number(body.size || 0);
  const ext = name.match(EXT)?.[1]?.toLowerCase();
  if (!ext) {
    return NextResponse.json({ error: "That file is not a song file. Use an .mp3, .m4a, .wav, .ogg or .flac." }, { status: 400 });
  }
  if (size > SONG_MAX_BYTES) {
    return NextResponse.json({ error: "That file is over 50 MB. An .mp3 version will be much smaller." }, { status: 400 });
  }
  const base = slugify(name.replace(EXT, "")) || "song";
  const fileName = `${Date.now()}-${base}.${ext}`;
  try {
    return NextResponse.json(await prepareSongUpload(fileName));
  } catch (e) {
    console.error("song upload prepare failed", e);
    return NextResponse.json({ error: "The upload could not start. Please try again in a moment." }, { status: 500 });
  }
}

// Step 2, local development only: the file itself (production uploads go straight to Supabase Storage).
export async function PUT(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Please sign in to admin again." }, { status: 401 });
  const fileName = new URL(req.url).searchParams.get("file") || "";
  if (!SAFE_NAME.test(fileName)) return NextResponse.json({ error: "Bad file name." }, { status: 400 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("");
  if (!file || typeof file === "string") return NextResponse.json({ error: "No file." }, { status: 400 });
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength > SONG_MAX_BYTES) return NextResponse.json({ error: "File too large." }, { status: 400 });
  try {
    await saveLocalSong(fileName, bytes);
  } catch {
    return NextResponse.json({ error: "Not available here." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
