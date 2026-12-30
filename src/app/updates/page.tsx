import type { Metadata } from "next";

import { PageHeading, PageShell } from "@/components/page-shell";
import shots from "@/data/update-shots.json";
import { UPDATES, type UpdateStep } from "@/data/updates";
import { loadPairsForClient } from "@/lib/pairs/loader";
import { NOINDEX } from "@/lib/site";
import { cn } from "@/lib/utils";
import { NewPairs } from "./new-pairs";

export const metadata: Metadata = { title: "更新日誌", ...NOINDEX };

type Size = [number, number];

/** 手機開 = 手機的畫面, 電腦開 = 電腦的畫面 (<picture>, 只會下載其中一張) */
function Shot({ part, alt, eager }: { part: UpdateStep; alt: string; eager: boolean }) {
  const { m, pc } = shots[part.shot] as { m?: number[]; pc?: number[] };
  const main = (pc ?? m) as Size, small = (m ?? pc) as Size;
  const src = (kind: "pc" | "m") => `/updates/${part.shot}-${kind}.webp`;
  return (
    <picture>
      {pc && m ? <source media="(max-width: 639px)" srcSet={src("m")} width={small[0]} height={small[1]} /> : null}
      <img src={src(pc ? "pc" : "m")} width={main[0]} height={main[1]} alt={alt} loading={eager ? "eager" : "lazy"} className="h-auto max-w-full rounded-xl border" />
    </picture>
  );
}

function Steps({ steps, className }: { steps: string[]; className?: string }) {
  return (
    <ol className={cn("space-y-1.5 text-sm", className)}>
      {steps.map((s, i) => (
        <li key={s} className="flex items-start gap-2">
          {/* 跟圖上的號碼同一個長相 */}
          <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-rose-600 text-xs font-bold text-white tabular-nums">{i + 1}</span>
          <span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function UpdatesPage() {
  const catalog = await loadPairsForClient();
  return (
    <main className="flex-1">
      <PageShell>
        <PageHeading title="更新日誌" />
        <div className="divide-y">
          {UPDATES.map((u, ui) => (
            <article key={u.id} id={u.id} className="scroll-mt-16 py-6 first:pt-2 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 lg:py-10">
              <header className="mb-4 lg:sticky lg:top-20 lg:mb-0 lg:self-start">
                <time dateTime={u.date} className="text-xs text-muted-foreground tabular-nums">{u.date.replaceAll("-", "/")}</time>
                <h2 className="mt-0.5 text-lg font-bold">
                  <a href={`#${u.id}`} className="hover:underline">{u.title}</a>
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">{u.where}</p>
              </header>
              <div className="space-y-8">
                {u.pairs ? <NewPairs pairs={u.pairs.flatMap((id) => catalog.filter((p) => p.pairId === id))} /> : null}
                {u.parts.map((part, pi) => (
                  <figure key={part.shot} className={cn("space-y-3", part.on === "m" && "sm:hidden", part.on === "pc" && "max-sm:hidden")}>
                    <figcaption>
                      <Steps steps={part.steps} className={part.mSteps ? "max-sm:hidden" : undefined} />
                      {part.mSteps ? <Steps steps={part.mSteps} className="sm:hidden" /> : null}
                    </figcaption>
                    <Shot part={part} alt={`${u.title}：${part.steps.join("、")}`} eager={ui === 0 && pi < 2} />
                  </figure>
                ))}
              </div>
            </article>
          ))}
        </div>
      </PageShell>
    </main>
  );
}
