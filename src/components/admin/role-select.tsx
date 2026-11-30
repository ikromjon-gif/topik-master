"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setUserRole } from "@/lib/admin/actions";
import { APP_ROLES, ROLE_LABEL, type AppRole } from "@/lib/admin/kinds";
import { cn } from "@/lib/cn";

export function RoleSelect({ userId, role, label, isSelf }: { userId: string; role: AppRole; label: string; isSelf: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState<AppRole>(role);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const id = `role-${userId}`;

  function change(next: AppRole) {
    const prev = value;
    setValue(next);
    setMsg(null);
    startTransition(async () => {
      const r = await setUserRole({ userId, role: next });
      if (r.ok) {
        setMsg({ ok: true, text: r.message });
        router.refresh();
      } else {
        setValue(prev);
        setMsg({ ok: false, text: r.error });
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="sr-only">{label} roli</label>
      <select
        id={id}
        value={value}
        disabled={pending}
        onChange={(e) => change(e.target.value as AppRole)}
        className="h-9 rounded-control border border-border bg-surface px-2 text-caption text-foreground focus:border-primary focus:ring-3 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
      >
        {APP_ROLES.map((r) => (
          <option key={r} value={r} disabled={isSelf && r !== "admin"}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      <span aria-live="polite" className={cn("text-xs", msg?.ok ? "text-success" : "text-danger")}>
        {pending ? "Saqlanmoqda…" : msg?.text}
      </span>
    </div>
  );
}
