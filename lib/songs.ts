// Turns a song link that sits on its own line in a blog post into a playable player.
// Works with Spotify, YouTube, SoundCloud, Apple Music, and direct audio files (.mp3 and friends),
// including songs uploaded from the admin editor.
//
// Every player is built here from a checked link, so nothing a post author types is passed through as raw HTML.

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function frame(src: string, title: string, height: number, kind: string): string {
  return (
    `<figure class="song song--${kind}">` +
    `<iframe src="${esc(src)}" title="${esc(title)}" height="${height}" loading="lazy" ` +
    `allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" ` +
    `referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` +
    `</figure>`
  );
}

function caption(label: string | null): string {
  return label ? `<figcaption>${esc(label)}</figcaption>` : "";
}

/** Returns the player HTML for a supported song link, or null if the link is not a song. */
export function songEmbed(rawUrl: string, label: string | null = null): string | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const title = label || "Song";

  // YouTube and YouTube Music
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtu.be") {
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/);
      if (m) id = m[1];
    }
    if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
    return frame(`https://www.youtube-nocookie.com/embed/${id}`, title, 315, "video").replace(
      "</figure>",
      `${caption(label)}</figure>`
    );
  }

  // Spotify
  if (host === "open.spotify.com") {
    const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,40})/);
    if (!m) return null;
    const [, type, id] = m;
    const short = type === "track" || type === "episode";
    return frame(`https://open.spotify.com/embed/${type}/${id}`, title, short ? 152 : 352, "spotify");
  }

  // SoundCloud (full track or playlist links; short on.soundcloud.com links are not supported by their player)
  if (host === "soundcloud.com") {
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const clean = `https://soundcloud.com/${parts.map(encodeURIComponent).join("/")}`;
    const isSet = parts[1] === "sets";
    const src =
      `https://w.soundcloud.com/player/?url=${encodeURIComponent(clean)}` +
      `&color=%23f0b35a&auto_play=false&hide_related=true&show_comments=false&show_reposts=false&visual=false`;
    return frame(src, title, isSet ? 300 : 166, "soundcloud");
  }

  // Apple Music
  if (host === "music.apple.com") {
    if (!/^\/[a-z]{2}\/(album|song|playlist|music-video)\//.test(u.pathname)) return null;
    const isSong = u.pathname.includes("/song/") || u.searchParams.has("i");
    const keep = u.searchParams.get("i");
    const src = `https://embed.music.apple.com${u.pathname}${keep ? `?i=${encodeURIComponent(keep)}` : ""}`;
    return frame(src, title, isSong ? 175 : 450, "apple");
  }

  // A direct audio file, such as an .mp3 uploaded from the admin editor
  if (AUDIO_EXT.test(u.pathname)) {
    return (
      `<figure class="song song--audio">` +
      caption(label) +
      `<audio controls preload="metadata" src="${esc(u.toString())}">` +
      `<a href="${esc(u.toString())}">Listen to ${esc(title)}</a>` +
      `</audio></figure>`
    );
  }

  return null;
}

const BARE = /^ {0,3}<?(https?:\/\/[^\s<>]+?)>? *$/;
const LINKED = /^ {0,3}\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\) *$/;

/**
 * Finds lines that are only a song link (either the bare link, or [Song name](link))
 * and swaps them for placeholders. Call `restore` on the final, sanitized HTML to put the players in.
 */
export function extractSongs(md: string): { md: string; restore: (html: string) => string } {
  const players: string[] = [];
  let inFence = false;
  const lines = md.split("\n").map((line) => {
    if (/^ {0,3}(```|~~~)/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    let player: string | null = null;
    const linked = line.match(LINKED);
    if (linked) player = songEmbed(linked[2], linked[1].trim());
    else {
      const bare = line.match(BARE);
      if (bare) player = songEmbed(bare[1]);
    }
    if (!player) return line;
    players.push(player);
    return `\nSONGPLAYER${players.length - 1}X\n`;
  });

  return {
    md: lines.join("\n"),
    restore: (html: string) =>
      players.length === 0
        ? html
        : html.replace(/<p>SONGPLAYER(\d+)X<\/p>/g, (whole, n) => players[Number(n)] ?? whole),
  };
}
