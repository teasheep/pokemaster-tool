// 「在排軸工具打開」的連結 (/axes?import=<…>): 一份軸整份塞進網址 —— MCP 的 simulate / get_stage 回給 AI 的那個連結
//   2026-12-14 使用者:「線上的人用 mcp 然後用他們自己的 AI 去跑排軸」→ AI 排好的軸要回得到排軸工具
//   MCP 本身只讀 (金鑰是「資料連線」那把唯讀金鑰): 連結不寫任何東西, 使用者在瀏覽器打開、按「儲存」才存成自己的軸 (只有自己看得到)
//   格式: deflate-raw 壓過的 JSON → base64url; 讀回來一律過 normalizeDoc (形狀不保證, 讀不懂的丟掉)
//   ⚠ 這個檔不可以標 "use client": MCP 的 route 與 /axes 的 page.tsx (server) 都用它
import { normalizeDoc, type AxisDoc } from "./doc";

/** 網址參數的上限 (字元): Cloudflare 收 16KB 的網址, 留一半給其他東西; 超過就不給連結 */
export const IMPORT_MAX = 8000;

const toB64url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** 打開那一份的網址 (/axes?import= 也通, 轉過來) */
export const importPath = (s: string) => `/axes/new?import=${s}`;

/** 一份軸 → 網址參數 (太長 = null) */
export async function encodeImport(doc: AxisDoc): Promise<string | null> {
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const s = toB64url(await pipe(json, new CompressionStream("deflate-raw")));
  return s.length <= IMPORT_MAX ? s : null;
}

/** 網址參數 → 一份軸 (讀不懂 = null; 解壓縮後超過 200KB 也不要) */
export async function decodeImport(s: string | null | undefined): Promise<AxisDoc | null> {
  if (!s || s.length > IMPORT_MAX || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const raw = await pipe(fromB64url(s), new DecompressionStream("deflate-raw"));
    if (raw.length > 200_000) return null;
    return normalizeDoc(JSON.parse(new TextDecoder().decode(raw)));
  } catch {
    return null;
  }
}
