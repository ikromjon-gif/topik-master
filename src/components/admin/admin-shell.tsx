import Link from "next/link";
import type { ReactNode } from "react";
import { AccessNotice } from "@/components/layout/access-notice";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ShieldIcon } from "@/components/ui/icons";
import { ROLE_LABEL, type AppRole } from "@/lib/admin/kinds";
import type { AdminContext } from "@/lib/admin/queries";
import { cn } from "@/lib/cn";

/** Xodim bo‘lmaganlar uchun holat kartalari; xodim bo‘lsa `null`. */
export function AdminGate({ ctx, next }: { ctx: AdminContext; next: string }) {
  if (ctx.state === "staff") return null;
  if (ctx.state === "forbidden") {
    return (
      <Card>
        <EmptyState
          icon={<ShieldIcon />}
          title="Bu bo‘lim faqat xodimlar uchun"
          description="Admin panelga muharrir, koreys tili mutaxassisi yoki administrator roli bilan kiriladi. Rolni administrator beradi."
        />
      </Card>
    );
  }
  return <AccessNotice state={ctx.state} icon={<ShieldIcon />} next={next} what="Admin panel" />;
}

const TABS = [
  { href: "/admin", label: "Umumiy" },
  { href: "/admin/content", label: "Kontent" },
  { href: "/admin/audio", label: "Audio" },
  { href: "/admin/users", label: "Foydalanuvchilar", adminOnly: true },
];

export function AdminTabs({ active, role }: { active: string; role: AppRole }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Admin bo‘limlari" className="flex gap-1 overflow-x-auto rounded-control bg-surface-muted p-1">
        {TABS.filter((t) => !t.adminOnly || role === "admin").map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active === t.href ? "page" : undefined}
            className={cn(
              "rounded-control px-3 py-1.5 text-caption font-semibold whitespace-nowrap transition-colors",
              active === t.href ? "bg-surface text-foreground shadow-card" : "text-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <Badge tone="primary" size="sm">
        <ShieldIcon />
        {ROLE_LABEL[role]}
      </Badge>
    </div>
  );
}

export function AdminSection({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5">{children}</div>;
}
