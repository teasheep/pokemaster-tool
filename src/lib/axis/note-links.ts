// 備註裡的連結 → 連結卡片 (2026-12-29 使用者:「不要一直指引使用者去觀看影片 那邊就是跟備註放一起 有連結自動變成會開新視窗的連結卡片就好」)
//   備註 = 自由文字; 網址從文字裡抽出來變卡片, 前後的字照留。軸自己的影片連結 (video_url) 也是備註的一張卡
export type NoteLink = {
  url: string;
  /** 哪一站 */
  site: string;
  /** 去掉 https:// 與 www. 的網址 */
  short: string;
};
export type NotePart = { text: string } | { link: NoteLink };

const SITES: [RegExp, string][] = [
  [/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, "YouTube"],
  [/(^|\.)(bilibili\.com|b23\.tv)$/, "bilibili"],
  [/(^|\.)(x\.com|twitter\.com)$/, "X"],
  [/(^|\.)(reddit\.com|redd\.it)$/, "Reddit"],
  [/^(drive|docs)\.google\.com$/, "Google 雲端硬碟"],
];

/** 只收 http / https; 看不懂的 = null */
export function noteLink(raw: string | null | undefined): NoteLink | null {
  const s = raw?.trim();
  if (!s || !/^https?:\/\//i.test(s)) return null;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, "");
    return { url: u.href, site: SITES.find(([re]) => re.test(host))?.[1] ?? host, short: (host + u.pathname + u.search).replace(/\/$/, "") };
  } catch {
    return null;
  }
}

/** 網址停在空白 / 中文 / 全形標點 */
const URL_RE = /https?:\/\/[^\s<>"'`\u3000-\u303f\u3400-\u9fff\uff00-\uffef]+/gi;

/** 備註拆成 字 / 連結 / 字 …; extra = 軸的影片連結 (備註裡已經有同一條就不重複) */
export function noteParts(note: string | null | undefined, extra?: string | null): NotePart[] {
  const out: NotePart[] = [];
  const seen = new Set<string>();
  const text = (s: string) => {
    if (s.trim()) out.push({ text: s.trim() });
  };
  const src = note ?? "";
  let at = 0;
  for (const m of src.matchAll(URL_RE)) {
    // 句尾的標點不算網址
    const raw = m[0].replace(/[.,;:!?)\]}]+$/, "");
    const link = noteLink(raw);
    if (!link) continue;
    text(src.slice(at, m.index));
    at = m.index + raw.length;
    if (seen.has(link.url)) continue;
    seen.add(link.url);
    out.push({ link });
  }
  text(src.slice(at));
  const ex = noteLink(extra);
  if (ex && !seen.has(ex.url)) out.push({ link: ex });
  return out;
}
export const noteLinks = (note: string | null | undefined, extra?: string | null): NoteLink[] => noteParts(note, extra).flatMap((p) => ("link" in p ? [p.link] : []));
