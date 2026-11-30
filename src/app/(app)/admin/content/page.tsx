import Link from "next/link";
import { AdminGate, AdminTabs } from "@/components/admin/admin-shell";
import { ContentTable } from "@/components/admin/content-table";
import { PageContainer } from "@/components/layout/page-container";
import { routeMetadata } from "@/components/layout/route-placeholder";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LayersIcon, SearchIcon } from "@/components/ui/icons";
import { CONTENT_STATUSES, KINDS, KIND_KEYS, STATUS_LABEL, allowedTargets, isKindKey, type ContentStatus, type KindKey } from "@/lib/admin/kinds";
import { getAdminContext, listItems } from "@/lib/admin/queries";
import { cn } from "@/lib/cn";

export const metadata = routeMetadata("/admin/content");
export const dynamic = "force-dynamic";

const META_LABEL: Partial<Record<KindKey, string>> = {
  plan: "Kunlar",
  vocab: "Daraja",
  grammar: "Daraja",
  reading: "Raqam",
  listening: "Raqam",
  writing: "Topshiriq",
};

type Search = { kind?: string; status?: string; page?: string; q?: string };

function hrefWith(base: Search, patch: Search): string {
  const p = new URLSearchParams();
  const merged = { ...base, ...patch };
  for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
  return `/admin/content?${p.toString()}`;
}

export default async function AdminContentPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const ctx = await getAdminContext();
  const title = "Kontent";
  const description = "Draft kontentni ko‘rib chiqish va holatini o‘zgartirish.";
  if (ctx.state !== "staff") {
    return (
      <PageContainer title={title} description={description}>
        <AdminGate ctx={ctx} next="/admin/content" />
      </PageContainer>
    );
  }

  const kind: KindKey = isKindKey(sp.kind) ? sp.kind : "plan";
  const status: ContentStatus | "all" = CONTENT_STATUSES.includes(sp.status as ContentStatus) ? (sp.status as ContentStatus) : sp.status === "all" ? "all" : "draft";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const q = (sp.q ?? "").slice(0, 60);
  const base: Search = { kind, status, q: q || undefined };
  const { items, hasMore } = await listItems(ctx.supabase, kind, status, page, q);
  const targets = allowedTargets(ctx.role);

  return (
    <PageContainer title={title} description={description}>
      <AdminTabs active="/admin/content" role={ctx.role} />

      <div className="flex flex-col gap-4">
        <nav aria-label="Kontent turi" className="flex flex-wrap gap-2">
          {KIND_KEYS.map((k) => (
            <Link
              key={k}
              href={hrefWith({ status }, { kind: k })}
              aria-current={k === kind ? "page" : undefined}
              className={buttonClasses({ size: "sm", variant: k === kind ? "primary" : "outline" })}
            >
              {KINDS[k].label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Holat" className="flex gap-1 rounded-control bg-surface-muted p-1">
            {[...CONTENT_STATUSES, "all" as const].map((s) => (
              <Link
                key={s}
                href={hrefWith(base, { status: s, page: undefined })}
                aria-current={s === status ? "page" : undefined}
                className={cn(
                  "rounded-control px-3 py-1.5 text-caption font-semibold whitespace-nowrap",
                  s === status ? "bg-surface text-foreground shadow-card" : "text-muted hover:text-foreground",
                )}
              >
                {s === "all" ? "Hammasi" : STATUS_LABEL[s]}
              </Link>
            ))}
          </nav>
          <form action="/admin/content" className="flex items-center gap-2" role="search" aria-label="Kontent qidiruvi">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="status" value={status} />
            <label htmlFor="admin-q" className="sr-only">Kalit yoki matn bo‘yicha qidirish</label>
            <input
              id="admin-q"
              name="q"
              defaultValue={q}
              placeholder="Kalit yoki matn"
              className="h-9 w-48 rounded-control border border-border bg-surface px-3 text-caption text-foreground focus:border-primary focus:ring-3 focus:ring-primary/20 focus:outline-none"
            />
            <button type="submit" className={buttonClasses({ size: "sm", variant: "outline" })} aria-label="Qidirish">
              <SearchIcon />
            </button>
          </form>
        </div>

        {items.length === 0 ? (
          <Card>
            <EmptyState
              icon={<LayersIcon />}
              title="Bu filtr bo‘yicha yozuv yo‘q"
              description={status === "draft" ? "Ko‘rib chiqilishi kerak bo‘lgan qoralama qolmagan." : "Boshqa holat yoki turni tanlang."}
            />
          </Card>
        ) : (
          <ContentTable kind={kind} items={items} targets={targets} metaLabel={META_LABEL[kind]} />
        )}

        {(page > 1 || hasMore) && (
          <nav aria-label="Sahifalar" className="flex items-center justify-between gap-3">
            {page > 1 ? (
              <Link href={hrefWith(base, { page: String(page - 1) })} className={buttonClasses({ size: "sm", variant: "outline" })}>
                Oldingi
              </Link>
            ) : <span />}
            <span className="text-caption text-muted tabular-nums">{page}-sahifa</span>
            {hasMore ? (
              <Link href={hrefWith(base, { page: String(page + 1) })} className={buttonClasses({ size: "sm", variant: "outline" })}>
                Keyingi
              </Link>
            ) : <span />}
          </nav>
        )}
      </div>
    </PageContainer>
  );
}
