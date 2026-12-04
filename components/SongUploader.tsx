"use client";

import { useRef, useState } from "react";

// Lets the admin upload a song file and drops a ready-made song line into the article text.
export default function SongUploader({ targetId }: { targetId: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "done" | "error"; text: string }>({ kind: "idle", text: "" });

  function insertLine(line: string) {
    const box = document.getElementById(targetId) as HTMLTextAreaElement | null;
    if (!box) return;
    const at = box.selectionStart ?? box.value.length;
    const before = box.value.slice(0, at);
    const after = box.value.slice(at);
    const pre = before.length === 0 || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const post = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
    box.value = before + pre + line + post + after;
    const cursor = (before + pre + line).length;
    box.focus();
    box.setSelectionRange(cursor, cursor);
  }

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setStatus({ kind: "error", text: "First choose a song file from your computer." });
      return;
    }
    setStatus({ kind: "busy", text: `Uploading "${file.name}". Larger songs can take a minute...` });
    try {
      const prep = await fetch("/api/admin/songs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size }),
      });
      const info = await prep.json();
      if (!prep.ok) throw new Error(info.error || "The upload could not start.");

      // Sent the same way Supabase's own library sends a signed upload, so it works in every browser.
      const form = new FormData();
      form.append("cacheControl", "31536000");
      form.append("", file);
      const put = await fetch(info.uploadUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: form });
      if (!put.ok) throw new Error("The song did not finish uploading. Please try again.");

      const title = file.name.replace(/\.[^.]+$/, "").replace(/[\[\]]/g, "").trim() || "Listen";
      insertLine(`[${title}](${new URL(info.publicUrl, window.location.origin).toString()})`);
      if (fileRef.current) fileRef.current.value = "";
      setStatus({
        kind: "done",
        text: "Done. A song line was added to your article where your cursor was. You can change the words inside the [ ] to rename it. Remember to save.",
      });
    } catch (e: any) {
      setStatus({ kind: "error", text: e?.message || "Something went wrong. Please try again." });
    }
  }

  return (
    <div className="song-tool">
      <p className="song-tool-title">Add a song</p>
      <p className="form-note" style={{ marginTop: 0 }}>
        <strong>From Spotify, YouTube, SoundCloud or Apple Music:</strong> copy the song&apos;s Share link and paste it
        into the article on a line by itself. It turns into a player when the post is shown.
      </p>
      <p className="form-note">
        <strong>Your own song file:</strong> choose an .mp3 (or .m4a, .wav) and press Upload.
      </p>
      <div className="song-tool-row">
        <input ref={fileRef} type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac" aria-label="Song file" />
        <button type="button" className="btn btn--ghost" onClick={upload} disabled={status.kind === "busy"}>
          {status.kind === "busy" ? "Uploading..." : "Upload song"}
        </button>
      </div>
      {status.text && (
        <p className="form-note" role={status.kind === "error" ? "alert" : "status"} style={status.kind === "error" ? { color: "var(--danger)" } : undefined}>
          {status.text}
        </p>
      )}
    </div>
  );
}
