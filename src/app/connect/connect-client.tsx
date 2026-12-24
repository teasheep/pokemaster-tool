"use client";

// 資料連線 — 一把跟著「人」走的唯讀金鑰: 你看得到哪些道館, 你的 AI 就讀得到哪些。
// 這頁刻意不寫教學文: 金鑰列 + 三種接法的可複製指令 + 可展開的回傳結構, 看到就會用。

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Glide, IconSwap, TabPage } from "@/components/motion";
import { errText } from "@/lib/error-text";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

// origin 是「外部世界的值」不是 state: 訂閱函式永遠不會回呼 (網址列不會自己變),
// 只是 useSyncExternalStore 要求的形狀。放模組層是為了維持同一個參照。
const subscribeOrigin = () => () => {};
const readOrigin = () => window.location.origin;
const readOriginOnServer = () => "";

/** 未按下「顯示」時金鑰的樣子 */
const MASK = "•".repeat(12);

const ROLE_LABELS: Record<string, string> = {
  admin: "管理員",
  member: "成員",
  advisor: "顧問",
};

function CopyButton({
  text,
  label,
  title = "複製",
  icon,
}: {
  text: string;
  label?: string;
  title?: string;
  icon?: ReactNode;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      title={title}
      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors hover:bg-accent"
    >
      <IconSwap on={done} a={icon ?? <Copy className="h-3.5 w-3.5" />} b={<Check className="h-3.5 w-3.5 text-emerald-500" />} />
      {label}
    </button>
  );
}

const TABS = [
  { id: "chat", label: "貼給 AI" },
  { id: "code", label: "Claude Code" },
  { id: "desktop", label: "Claude Desktop" },
  // 排軸工具的 MCP (/api/mcp, 2026-12-14 從 sim 搬進來): 同一把金鑰, 讓自己的 AI 查關卡 / 招式、跑一份軸
  { id: "axes", label: "排軸 MCP" },
] as const;

export function ConnectClient({
  token,
  gyms,
}: {
  token: string | null;
  gyms: { name: string; role: string }[];
}) {
  const [key, setKey] = useState(token);
  const [show, setShow] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("chat");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);

  // origin 只有瀏覽器知道, 但**不能在 render 時直接讀 window** — server render 出來是
  // 空字串、client 第一次 render 是完整網址, 兩邊文字對不起來就是 hydration mismatch
  // (React #418, 線上實測有噴)。改成掛載後才補上: 首次 render 兩邊都是空的, 一致。
  // 用 useSyncExternalStore 而不是 useEffect+setState — 後者是在 effect 裡同步 setState,
  // 會觸發串聯 render (eslint react-hooks/set-state-in-effect 擋), 這裡本來就只是「讀外部值」。
  const origin = useSyncExternalStore(subscribeOrigin, readOrigin, readOriginOnServer);
  const endpoint = `${origin}/api/export`;
  const url = `${endpoint}?key=${key ?? ""}`;
  const masked = `${endpoint}?key=${MASK}`;
  // 未顯示時把金鑰整串換掉 (replaceAll: 同一段可能出現兩次; key 為 null 時原樣回傳 —
  // replace("") 會從第 0 個字插進去)
  const hide = (text: string) => (key ? text.replaceAll(key, MASK) : text);

  const snippets: Record<(typeof TABS)[number]["id"], { label?: string; text: string }[]> = {
    // 聊天視窗只餵得了一個網址 (帶不了標頭) → 這一格維持 ?key=
    chat: [{ text: `讀取 ${url}\n這是我的道館現況, 依這份資料規劃道館戰。` }],
    // 能自己下指令的工具走標頭: 金鑰不會落在伺服器的存取記錄與瀏覽器歷史裡。
    // 兩種寫法都給 —— Windows PowerShell 的 `curl` 是 Invoke-WebRequest 的別名, 吃不到 -s / -H; curl.exe 才是真的 curl。
    code: [
      { label: "macOS / Linux", text: `curl -sH "Authorization: Bearer ${key ?? ""}" ${endpoint}` },
      { label: "Windows PowerShell", text: `curl.exe -sH "Authorization: Bearer ${key ?? ""}" ${endpoint}` },
    ],
    // Claude Code 帶得了標頭; claude.ai / Claude Desktop 的自訂連接器只填得了網址 → ?key=
    axes: [
      {
        label: "Claude Code",
        text: `claude mcp add --transport http pm-gym-axes ${origin}/api/mcp --header "Authorization: Bearer ${key ?? ""}"`,
      },
      { label: "claude.ai / Claude Desktop", text: `${origin}/api/mcp?key=${key ?? ""}` },
    ],
    desktop: [
      {
        text: JSON.stringify(
          { mcpServers: { "pm-gym": { command: "npx", args: ["-y", "mcp-server-fetch"] } } },
          null,
          2
        ),
      },
    ],
  };

  async function rotate() {
    setAsk(false);
    setBusy(true);
    const { data, error } = await createClient().rpc("rotate_my_export_token");
    setBusy(false);
    if (error) {
      toast.error("重設失敗", { description: errText(error) });
      return;
    }
    setKey(data ?? null);
    setShow(true);
    toast.success("已產生新金鑰");
  }

  return (
    <div className="space-y-5">
      <AlertDialog open={ask} onOpenChange={setAsk}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>重設金鑰</AlertDialogTitle>
            <AlertDialogDescription>重設後，舊的金鑰將立即失效。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => void rotate()}>重設</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* 金鑰 */}
      <div className="flex items-center gap-1.5 rounded-xl border bg-card p-2">
        <code className="min-w-0 flex-1 truncate px-1 font-mono text-xs">
          {show ? url : masked}
        </code>
        <button
          onClick={() => setShow((v) => !v)}
          title={show ? "隱藏" : "顯示"}
          className="rounded-md border p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
        <CopyButton text={url} title="複製網址" />
        <CopyButton
          text={key ?? ""}
          title="複製金鑰"
          icon={<KeyRound className="h-3.5 w-3.5" />}
        />
        <button
          onClick={() => setAsk(true)}
          disabled={busy}
          title="重設金鑰"
          className="rounded-md border p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 這把金鑰讀得到的範圍 = 你的身分 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {gyms.length === 0 ? (
          <span className="text-sm text-muted-foreground">尚未加入任何道館</span>
        ) : (
          gyms.map((g) => (
            <Badge key={g.name} variant="secondary" className="gap-1 font-normal">
              {g.name}
              <span className="text-muted-foreground">{ROLE_LABELS[g.role] ?? g.role}</span>
            </Badge>
          ))
        )}
      </div>

      {/* 三種接法 — 指令本身就是說明 */}
      <div>
        <div className="flex gap-1 border-b">
          {TABS.map((t) => (
            <button
              key={t.id}
              data-on={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors max-sm:min-h-11 max-sm:flex-1 max-sm:px-1 max-sm:text-xs",
                tab === t.id
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
          <Glide kind="line" className="bg-primary" />
        </div>
        {/* 一段一顆複製鈕, 放在指令外面; 指令換行不左右捲 */}
        <TabPage at={TABS.findIndex((t) => t.id === tab)} className="mt-3 space-y-3">
          {snippets[tab].map((s) => (
            <div key={s.label ?? tab}>
              <div className="mb-1 flex min-h-7 items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{s.label}</span>
                <CopyButton text={s.text} label="複製" />
              </div>
              <pre className="rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed break-all whitespace-pre-wrap">
                <code>{show ? s.text : hide(s.text)}</code>
              </pre>
            </div>
          ))}
        </TabPage>
      </div>

      {/* 回傳結構 — 需要時才展開 */}
      <details className="rounded-xl border bg-card/50">
        <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium">回傳內容</summary>
        <pre className="overflow-x-auto border-t px-4 py-3 text-xs leading-relaxed">
          <code>{`{
  "owner":  { "name": "…" },
  "me":     { "pairs": [{ "name", "type", "role", "star", "potential", "superAwakening", "sixEx" }] },
  "gyms": [{
    "name", "myRole",
    "members":  [{ "name", "role", "availability", "tickets": { "remaining", "cap" }, "candies",
                   "typeFocus": { "want": [], "invested": [] },
                   "pairs": [{ "name", "type", "role", "grade", "superAwakening" }] }],
    "gymPairs": [{ "name", "type" }],
    "teams":    [{ "name", "type", "tag", "note", "pairs": [{ "name", "minGrade" }] }],
    "battle":   { "name", "status", "currentRound",
                  "stages": [{ "seq", "weakType", "logs": [{ "memberId", "round", "role", "ticketsUsed" }] }] }
  }]
}

grade 0-10: 0 = 未持有 ・ 1-5 = 寶1-寶5 ・ 6-10 = 超覺醒1-5
typeFocus: 成員自選的屬性 — want = 想投入資源 ・ invested = 已投入較多 (裝備/等級/潛能)`}</code>
        </pre>
      </details>
    </div>
  );
}
