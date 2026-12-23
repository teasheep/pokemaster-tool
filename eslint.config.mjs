import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored 3rd-party JS (pomatools deobfuscated bundle, opencv WASM glue)
    "assets/**",
    "public/opencv/**",
    // 上游的原始檔 (不進 git; 壓縮過的 bundle 會讓 eslint 自己當掉: Invalid string length) 與本機筆記 (不進 git)
    ".game-source/**",
    "docs/**",
    // One-off dev/diag scripts — kept for reproducibility, not subject to project lint
    "scripts/dev/**",
    // supabase CLI 本地 stack 的產生檔 (不是專案原始碼)
    "supabase/.temp/**",
    "supabase/.branches/**",
    // OpenNext/wrangler 的建置產物 (跟 .next 同性質, 不是專案原始碼)
    ".open-next/**",
    ".wrangler/**",
  ]),
]);

export default eslintConfig;
