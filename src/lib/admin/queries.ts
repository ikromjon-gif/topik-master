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

export type AdminAudio = {
  id: string;
  key: string;
  storage_path: string;
  mime: string;
  duration_ms: number | null;
  provider: string;
  status: ContentStatus;
  rights_status: "unverified" | "verified" | "revoked";
  proof_url: string | null;
  source: { key: string; name: string; license_status: string; proof_url: string | null } | null;
  words: { key: string; term: string }[];
  playUrl: string | null;
};

/** Lug‘at talaffuzi yozuvlari (xodimlar uchun; tinglash uchun 1 soatlik signed URL). */
export async function listVocabAudio(supabase: SupabaseClient): Promise<AdminAudio[]> {
  const { data } = await supabase
    .from("audio_assets")
    .select("id, key, storage_path, mime, duration_ms, provider, status, rights_status, proof_url, source:sources(key, name, license_status, proof_url)")
    .like("storage_path", "audio/vocab/%")
    .order("created_at", { ascending: false })
    .limit(100);
  type Row = Omit<AdminAudio, "words" | "playUrl" | "source"> & { source: AdminAudio["source"] | AdminAudio["source"][] };
  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { data: links } = await supabase.from("audio_links").select("asset_id, entity_id").eq("entity_table", "vocab_entries").in("asset_id", ids);
  const linkRows = (links ?? []) as { asset_id: string; entity_id: string }[];
  const entryIds = [...new Set(linkRows.map((l) => l.entity_id))];
  const { data: entries } = entryIds.length ? await supabase.from("vocab_entries").select("id, key, term").in("id", entryIds) : { data: [] };
  const eMap = new Map(((entries ?? []) as { id: string; key: string; term: string }[]).map((e) => [e.id, e]));
  const paths = rows.map((r) => r.storage_path.replace(/^audio\//, ""));
  const { data: signed } = await supabase.storage.from("audio").createSignedUrls(paths, 60 * 60);
  const urlByPath = new Map((signed ?? []).filter((x) => x.signedUrl && !x.error).map((x) => [x.path, x.signedUrl]));
  return rows.map((r) => ({
    ...r,
    source: Array.isArray(r.source) ? (r.source[0] ?? null) : r.source,
    words: linkRows.filter((l) => l.asset_id === r.id).map((l) => eMap.get(l.entity_id)).filter(Boolean) as { key: string; term: string }[],
    playUrl: urlByPath.get(r.storage_path.replace(/^audio\//, "")) ?? null,
  }));
}

export type RecordingSource = {
  id: string;
  key: string;
  kind: string;
  name: string;
  holder: string | null;
  license: string | null;
  license_status: string;
  proof_url: string | null;
  attribution_text: string | null;
  commercial_use: boolean;
  redistribution_allowed: boolean;
};

export async function listRecordingSources(supabase: SupabaseClient): Promise<RecordingSource[]> {
  const { data } = await supabase
    .from("sources")
    .select("id, key, kind, name, holder, license, license_status, proof_url, attribution_text, commercial_use, redistribution_allowed")
    .in("kind", ["original_recording", "licensed_third_party"])
    .order("created_at", { ascending: false });
  return (data ?? []) as RecordingSource[];
}
