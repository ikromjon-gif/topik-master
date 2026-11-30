"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { setContentStatus } from "@/lib/admin/actions";
import { STATUS_LABEL, type ContentStatus, type KindKey } from "@/lib/admin/kinds";
import type { AdminItem } from "@/lib/admin/queries";
import { cn } from "@/lib/cn";

const STATUS_TONE: Record<ContentStatus, BadgeTone> = { draft: "neutral", reviewed: "primary", verified: "success" };

const ACTION_LABEL: Record<ContentStatus, string> = {
  draft: "Qoralamaga qaytarish",
  reviewed: "Ko‘rib chiqildi",
  verified: "Tasdiqlash",
};

/**
 * Kontent ro‘yxati: bitta yoki tanlangan yozuvlarning holatini o‘zgartirish.
 * Tugmalar faqat foydalanuvchi roli ruxsat bergan holatlar uchun chiqadi
 * (yakuniy tekshiruvni baribir DB qiladi).
 */
export function ContentTable({
  kind,
  items,
  targets,
  metaLabel,
}: {
  kind: KindKey;
  items: AdminItem[];
  targets: ContentStatus[];
  metaLabel?: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const allSelected = items.length > 0 && selected.size === items.length;

  function run(ids: string[], to: ContentStatus) {
    setResult(null);
    startTransition(async () => {
      const r = await setContentStatus({ kind, to, ids });
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) {
        setSelected(new Set());
        router.refresh();
      }
    });
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tanlanganlar bilan amal">
        <span className="text-caption text-muted tabular-nums">Tanlangan: {selected.size}</span>
        {targets.map((to) => (
          <button
            key={to}
            type="button"
            disabled={pending || selected.size === 0}
            onClick={() => run([...selected], to)}
            className={buttonClasses({ size: "sm", variant: to === "draft" ? "outline" : "primary" })}
          >
            {ACTION_LABEL[to]}
          </button>
        ))}
      </div>

      <p aria-live="polite" className={cn("min-h-5 text-caption", result?.ok ? "text-success" : "text-danger")}>
        {pending ? "Saqlanmoqda…" : result?.text}
      </p>

      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full min-w-[640px] text-left text-body">
          <caption className="sr-only">Kontent yozuvlari</caption>
          <thead className="bg-surface-muted text-caption text-muted">
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Hammasini tanlash"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
                  className="size-4 accent-[var(--color-primary)]"
                />
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Kalit</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">Mazmun</th>
              {metaLabel && <th scope="col" className="px-3 py-2.5 font-semibold">{metaLabel}</th>}
              <th scope="col" className="px-3 py-2.5 font-semibold">Holat</th>
              <th scope="col" className="px-3 py-2.5 font-semibold"><span className="sr-only">Amallar</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-border align-top">
                <td className="px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label={`${item.key} ni tanlash`}
                    checked={selected.has(item.id)}
                    onChange={() => toggle(item.id)}
                    className="size-4 accent-[var(--color-primary)]"
                  />
                </td>
                <td className="px-3 py-3 font-mono text-caption whitespace-nowrap text-muted">{item.key}</td>
                <td className="max-w-[28rem] px-3 py-3">
                  <p lang="ko" className="line-clamp-2 text-foreground">{item.title}</p>
                  {item.authored_by === "ai" && <span className="text-xs text-muted">AI qoralama</span>}
                </td>
                {metaLabel && <td className="px-3 py-3 tabular-nums text-muted">{item.meta ?? "—"}</td>}
                <td className="px-3 py-3">
                  <Badge tone={STATUS_TONE[item.status]} size="sm">{STATUS_LABEL[item.status]}</Badge>
                </td>
                <td className="px-3 py-3">
                  <div className="flex justify-end gap-1.5">
                    {targets
                      .filter((to) => to !== item.status)
                      .map((to) => (
                        <button
                          key={to}
                          type="button"
                          disabled={pending}
                          onClick={() => run([item.id], to)}
                          className={buttonClasses({ size: "sm", variant: to === "draft" ? "ghost" : "secondary" })}
                          aria-label={`${item.key}: ${ACTION_LABEL[to]}`}
                        >
                          {ACTION_LABEL[to]}
                        </button>
                      ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
