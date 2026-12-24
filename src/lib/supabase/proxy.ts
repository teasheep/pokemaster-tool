import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import type { Database } from "@/lib/supabase/types";
import { hasSupabaseAuthCookie, proxyMode } from "@/lib/supabase/session-cookie";

// /api/export 自己用個人金鑰授權 (給外部 AI 讀), 不能被導去登入頁
const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/auth/callback",
  // One Tap 的落地點 — 它自己會檢查 session, 沒有就導回 /login?error=onetap_no_session。
  // 交給 middleware 擋的話只會靜默導回登入頁, 分不出「沒登入」還是「cookie 被瀏覽器擋掉」。
  "/auth/one-tap",
  "/share",
  "/pairs",
  "/welcome",
  "/api/export",
  // 排軸工具的 MCP (給 AI 用): 跟 /api/export 一樣用「資料連線」的個人金鑰自己授權 (app/api/mcp/route.ts)
  "/api/mcp",
  // 法遵頁。**一定要公開** —— Google OAuth 審核會去打這兩個網址, 被登入牆擋住就過不了
  // (審核端沒有 session, 看到的會是 /login)。內容本來也就是公開文件。
  "/privacy",
  "/terms",
  // 更新日誌: 圖都是假資料; 公開是為了貼到群組誰點都打得開 (NOINDEX, 不進搜尋)
  "/updates",
];

/**
 * 只公開「底下那一層」、本身不公開的路徑 (前綴比對, 不含它自己)。
 * 排軸工具: 「有連結就能看」的軸要免登入打得開 (/axes/<id>), 排軸頁自己擋 (RLS + get_link_axis);
 * /axes 首頁本身不公開 —— 公開的話訪客會先串流出骨架才被頁面導去登入 (AGENTS「redirect + loading.tsx」)。
 * 引擎的 /api/axis 仍然要登入 (不在這兩份清單)。
 */
const PUBLIC_CHILDREN = ["/axes/"];

/**
 * 需要登入的頁面的第一層 (src/app 底下)。不在這裡也不公開的網址 = 站上根本沒有 → 放行給 Next 畫 404,
 * 不然訪客打錯網址看到的是登入頁。新增頁面要加進來 (tests/unknown-path.test.ts 比對 src/app 的資料夾);
 * 漏了也不會漏資料 —— 每個受保護的頁面都自己擋。
 */
export const GUARDED_SECTIONS = ["api", "auth", "axes", "connect", "dev", "gyms", "inventory", "profile", "resources", "upload"];

// cookie 的判讀與「這一趟要不要打網路」的決定都在 session-cookie.ts (純函式, 有測試)。
// hasSupabaseAuthCookie 從這裡再匯出一次 —— server.ts 一直是從 proxy 匯入它的。
export { hasSupabaseAuthCookie };

let warnedMissingEnv = false;

export async function proxySupabase(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // 根路徑不做前綴比對 —— `"/" + "/"` 會讓所有 `//foo` 開頭的路徑都算公開
  const isPublic =
    !GUARDED_SECTIONS.includes(pathname.split("/")[1] ?? "") && pathname.length > 1 && !pathname.startsWith("//") ||
    PUBLIC_ROUTES.some((route) => pathname === route || (route !== "/" && pathname.startsWith(`${route}/`))) ||
    PUBLIC_CHILDREN.some((p) => pathname.startsWith(p) && pathname.length > p.length);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    // 開發階段 (.env.local 還沒填) 照舊放行, 站台才能空跑。
    // 生產環境不行: 少了環境變數等於整面登入牆靜默消失, 而且沒有任何徵兆 —
    // 這種一定要明確壞掉 (503), 不能 fail-open。
    if (process.env.NODE_ENV === "production") {
      if (!warnedMissingEnv) {
        warnedMissingEnv = true;
        console.error(
          "[proxy] 缺少 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY — 生產環境一律回 503, 不放行任何路由"
        );
      }
      return new NextResponse(
        "伺服器未設定 Supabase, 暫時無法服務。請確認部署時有帶 NEXT_PUBLIC_SUPABASE_URL 與 NEXT_PUBLIC_SUPABASE_ANON_KEY。",
        {
          status: 503,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "no-store",
          },
        }
      );
    }
    return NextResponse.next({ request });
  }

  // 這一趟要不要問 Supabase (session-cookie.ts, 純函式):
  //   guest         完全沒有 cookie
  //   optimistic    cookie 在、access token 還很新 → **不打網路**
  //   authoritative 快到期 / 已過期 / 讀不出來 / 在登入註冊頁 → 走完整流程
  const mode = proxyMode(request.cookies.getAll(), pathname, Date.now());

  // 訪客: 不必建 Supabase client, 也不必問 Supabase。
  // (Worker 在 SJC、Supabase 在新加坡, 每一趟都是跨太平洋; 訪客本來就沒東西可刷新。)
  if (mode === "guest") {
    if (isPublic) return NextResponse.next({ request });
    // 沒有 cookie 就沒有「剛輪替的 session」要保留, 直接導向即可
    return NextResponse.redirect(loginUrl(request, pathname));
  }

  // 樂觀通過 —— 這是整個改動的重點: 已登入者的每一次導覽原本都要付一趟跨太平洋的
  // auth 往返 (實測 77-973ms, 常常比頁面自己的工作還久), 而那一趟只是為了做「要不要
  // 導去登入頁」這個決定。真正的權威判斷在頁面的 getSessionUser() —— 它仍然是 getUser(),
  // 仍然向 Supabase 驗簽。偽造 cookie 的人最多讓自己多渲染一次馬上被導走的頁面。
  //
  // ⚠ 成立的三個前提 (改動任何一個之前先回來看這裡):
  //   1. **每個受保護的頁面/路由都自己 getSessionUser() 後 redirect / 401**
  //      (2026-09-07 重新全數確認過; /api/catalog 當時是唯一的例外, 已補上自己的檢查)。
  //      新增受保護的頁面時**一定要自己擋**, 不可以只靠 middleware。
  //   2. token 快到期時仍然走完整流程 (REFRESH_MARGIN_S), 輪替後的 cookie 才寫得回去。
  //   3. /login 與 /register 仍然權威判斷, 否則壞掉的 cookie 會在兩頁之間彈跳。
  if (mode === "optimistic") {
    return NextResponse.next({ request });
  }

  // 以下是權威流程: getUser() 會向 Supabase 驗簽, 並在需要時刷新 + 輪替 session cookie。
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublic) {
    return redirectWithSession(loginUrl(request, pathname), supabaseResponse);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const url = request.nextUrl.clone();
    // 與 safeNextPath 的預設落點、首頁對登入者的 redirect 一致 (都是 /gyms) ——
    // 同一個概念三個落點, 使用者誤點「登入」會落在圖鑑而不是道館
    url.pathname = "/gyms";
    url.search = "";
    return redirectWithSession(url, supabaseResponse);
  }

  return supabaseResponse;
}

/**
 * 登入頁網址 (帶原路徑當 redirect)。
 * redirect 只放站內路徑 — `//host` 會被瀏覽器當成外站 (open redirect),
 * 這裡就不要產生, 讓登入頁那邊的同款檢查當第二道關。
 */
function loginUrl(request: NextRequest, pathname: string): URL {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  if (pathname.startsWith("/") && !pathname.startsWith("//")) {
    url.searchParams.set("redirect", pathname);
  } else {
    url.searchParams.delete("redirect");
  }
  return url;
}

/**
 * 建 redirect response, 並把 getUser() 可能剛輪替 (refresh) 的 auth cookie
 * 從工作用 response 複製過去。否則 token 在「正好要 redirect 時」刷新會遺失,
 * 造成 server/瀏覽器 session 脫鉤 → 官方 SSR guide 點名的登出迴圈。
 */
function redirectWithSession(url: URL, supabaseResponse: NextResponse): NextResponse {
  const redirectRes = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectRes.cookies.set(cookie);
  });
  return redirectRes;
}
