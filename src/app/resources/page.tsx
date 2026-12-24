import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeading, PageShell } from "@/components/page-shell";
import { getMyMemberships } from "@/lib/gym/active-gym";
import { NOINDEX } from "@/lib/site";
import { getSessionUser } from "@/lib/supabase/server";
import { parseResourceParams } from "./resource-tabs";
import { ResourcesClient } from "./resources-client";

export const metadata: Metadata = { title: "我的資源", ...NOINDEX };

export const dynamic = "force-dynamic";

/** 我的資源 — 道具 / 裝備套裝 / 裝備 / 屬性四個分頁 (resources-client.tsx) */
export default async function ResourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) redirect("/login?redirect=/resources");
  const { active } = await getMyMemberships(user.id);

  return (
    <main className="flex-1">
      <PageShell>
        <PageHeading title="我的資源" />
        <ResourcesClient gymId={active?.gymId ?? null} memberId={active?.memberId ?? null} {...parseResourceParams(sp)} />
      </PageShell>
    </main>
  );
}
