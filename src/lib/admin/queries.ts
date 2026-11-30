import type { SupabaseClient } from "@supabase/supabase-js";
import { getLearningContext } from "@/lib/learning/queries";
import { CONTENT_STATUSES, KINDS, KIND_KEYS, isStaff, type AppRole, type ContentStatus, type KindKey } from "./kinds";

export type AdminContext =
  | { state: "not-configured" | "signed-out" }
  | { state: "forbidden"; role: AppRole | null }
  | { state: "staff"; supabase: SupabaseClient; userId: string; email: string | null; role: AppRole };

/** Admin sahifalari uchun: faqat editor, korean_expert va admin. */
export async function getAdminContext(): Promise<AdminContext> {
  const ctx = await getLearningContext();
  if (ctx.state !== "signed-in") return { state: ctx.state };
  const role = ctx.profile?.role ?? null;
  if (!isStaff(role)) return { state: "forbidden", role };
  return { state: "staff", supabase: ctx.supabase, userId: ctx.userId, email: ctx.email, role };
}

export type StatusCounts = Record<KindKey, Record<ContentStatus, number>>;

/** Har bir tur bo‘yicha draft / reviewed / verified soni (RLS: xodim hammasini ko‘radi). */
export async function getStatusCounts(supabase: SupabaseClient): Promise<StatusCounts> {
  const entries = await Promise.all(
    KIND_KEYS.map(async (k) => {
      const spec = KINDS[k];
      let q = supabase.from(spec.table).select("status");
      if (spec.filter) q = q.eq(spec.filter[0], spec.filter[1]);
      const { data } = await q;
      const counts = Object.fromEntries(CONTENT_STATUSES.map((s) => [s, 0])) as Record<ContentStatus, number>;
      for (const r of (data ?? []) as { status: ContentStatus }[]) counts[r.status] += 1;
      return [k, counts] as const;
    }),
  );
  return Object.fromEntries(entries) as StatusCounts;
}

export type AdminItem = {
  id: string;
  key: string;
  status: ContentStatus;
  authored_by: "human" | "ai";
  title: string;
  meta: string | number | null;
  updated_at: string;
};

export const PAGE_SIZE = 50;

export async function listItems(
  supabase: SupabaseClient,
  kind: KindKey,
  status: ContentStatus | "all",
  page: number,
  search: string,
): Promise<{ items: AdminItem[]; hasMore: boolean }> {
  const spec = KINDS[kind];
  let q = supabase.from(spec.table).select(spec.select).order(spec.order);
  if (spec.filter) q = q.eq(spec.filter[0], spec.filter[1]);
  if (status !== "all") q = q.eq("status", status);
  const term = search.trim().replace(/[%,()]/g, "");
  if (term) q = q.or(`key.ilike.%${term}%,${spec.titleColumn}.ilike.%${term}%`);
  const from = (page - 1) * PAGE_SIZE;
  // Bitta ortiq yozuv: keyingi sahifa bormi
  const { data } = await q.range(from, from + PAGE_SIZE);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const items = rows.slice(0, PAGE_SIZE).map((r) => ({
    id: String(r.id),
    key: String(r.key),
    status: r.status as ContentStatus,
    authored_by: r.authored_by as "human" | "ai",
    title: String(r[spec.titleColumn] ?? r.stem_ko ?? "—"),
    meta: (spec.metaColumn ? (r[spec.metaColumn] as string | number | null) : null) ?? null,
    updated_at: String(r.updated_at),
  }));
  return { items, hasMore: rows.length > PAGE_SIZE };
}

export type AdminUser = {
  id: string;
  email: string | null;
  display_name: string | null;
  role: AppRole;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
};

/** Faqat admin uchun (DB funksiyasi boshqalarga 42501 qaytaradi). */
export async function listUsers(supabase: SupabaseClient): Promise<AdminUser[] | null> {
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) return null;
  return (data ?? []) as AdminUser[];
}
