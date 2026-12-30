export type Language = "vi" | "en";

/**
 * The scheme that opens the app. The part after `open` is the address of a
 * screen in the app, so both have to change together.
 */
const APP = "mmusic://open";

const texts = {
  vi: {
    song: "Bài hát",
    playlist: "Danh sách phát",
    songs: (count: number) => `${count} bài hát`,
    open: "Mở trong MMusic",
    hint: "Nút này chỉ hoạt động trên điện thoại đã cài ứng dụng MMusic.",
    gone: "Liên kết không còn dùng được",
    goneHint: "Bài hát đã bị gỡ, hoặc danh sách phát không còn được chia sẻ.",
  },
  en: {
    song: "Song",
    playlist: "Playlist",
    songs: (count: number) => (count === 1 ? "1 song" : `${count} songs`),
    open: "Open in MMusic",
    hint: "The button only works on a phone that has the MMusic app.",
    gone: "This link no longer works",
    goneHint: "The song was removed, or the playlist is no longer shared.",
  },
};

export function songPage(
  language: Language,
  song: { id: string; name: string; artists: string[] },
): string {
  return page(language, {
    kind: texts[language].song,
    title: song.name,
    detail: song.artists.join(", "),
    link: `${APP}/songs/${encodeURIComponent(song.id)}`,
  });
}

export function playlistPage(
  language: Language,
  playlist: { code: string; name: string; count: number },
): string {
  return page(language, {
    kind: texts[language].playlist,
    title: playlist.name,
    detail: texts[language].songs(playlist.count),
    link: `${APP}/shared/${encodeURIComponent(playlist.code)}`,
  });
}

export function gonePage(language: Language): string {
  const { gone, goneHint } = texts[language];
  return page(language, { kind: "MMusic", title: gone, detail: goneHint });
}

/** Without a script: the content security policy allows none, and none is needed. */
function page(
  language: Language,
  content: { kind: string; title: string; detail: string; link?: string },
): string {
  const { open, hint } = texts[language];
  const [kind, title, detail] = [content.kind, content.title, content.detail].map(escapeHtml);
  const button = content.link
    ? `<a href="${escapeHtml(content.link)}">${open}</a><p class="hint">${hint}</p>`
    : "";
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · MMusic</title>
<meta property="og:site_name" content="MMusic">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${detail}">
<style>
body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #14121c; color: #fff; font: 16px/1.5 system-ui, sans-serif; }
main { box-sizing: border-box; width: 100%; max-width: 28rem; padding: 2rem 1.5rem; }
h1 { margin: 0 0 .25rem; font-size: 1.75rem; line-height: 1.25; overflow-wrap: anywhere; text-wrap: balance; }
p { margin: 0; color: #c9c6d4; }
a { display: block; margin: 2rem 0 .75rem; padding: .875rem; border-radius: .5rem; background: #fff; color: #14121c; font-weight: 600; text-align: center; text-decoration: none; }
a:focus-visible { outline: 3px solid #9d8cff; outline-offset: 3px; }
.hint { font-size: .875rem; }
</style>
</head>
<body>
<main>
<p>${kind}</p>
<h1>${title}</h1>
<p>${detail}</p>
${button}
</main>
</body>
</html>
`;
}

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => entities[character] as string);
}
