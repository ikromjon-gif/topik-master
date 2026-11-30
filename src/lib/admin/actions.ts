"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { APP_ROLES, CONTENT_STATUSES, KINDS, KIND_KEYS, TRANSLATABLE, allowedTargets, statusPatch, type ContentStatus, type KindKey } from "./kinds";
import { getAdminContext } from "./queries";

export type AdminActionResult = { ok: true; message: string } | { ok: false; error: string };

const statusSchema = z.object({
  kind: z.enum(KIND_KEYS as [KindKey, ...KindKey[]]),
  to: z.enum(CONTENT_STATUSES as [ContentStatus, ...ContentStatus[]]),
  ids: z.array(z.string().uuid()).min(1).max(50),
});

function refreshAll() {
  for (const p of ["/admin", "/admin/content", "/dashboard", "/plan", "/vocabulary", "/grammar", "/reading", "/listening", "/writing"]) {
    revalidatePath(p);
  }
}

/**
 * Asosiy yozuvlar va ularning bog‘liq yozuvlari (misollar, variantlar, izohlar,
 * matnlar, tarjimalar) statusini birga o‘zgartiradi. Huquqni RLS va DB
 * triggerlari tekshiradi; bu yerda faqat foydalanuvchiga tushunarli xabar.
 *
 * Draft'ga qaytarishda boshqa savollar bilan umumiy bo‘lishi mumkin bo‘lgan
 * yuqori yozuvlar (matn, rubrika) o‘zgartirilmaydi.
 */
export async function setContentStatus(input: { kind: string; to: string; ids: string[] }): Promise<AdminActionResult> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "So‘rov noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff") return { ok: false, error: "Bu amal faqat xodimlar uchun." };
  const { kind, to, ids } = parsed.data;
  if (!allowedTargets(ctx.role).includes(to)) {
    return { ok: false, error: to === "verified" ? "Tasdiqlashni faqat koreys tili mutaxassisi qila oladi." : "Ruxsat yo‘q." };
  }

  const spec = KINDS[kind];
  const patch = statusPatch(to, ctx.userId);
  const db = ctx.supabase;

  // Asosiy yozuvlar (turga tegishliligini filtr bilan tekshiramiz)
  let rootQ = db.from(spec.table).select("*").in("id", ids);
  if (spec.filter) rootQ = rootQ.eq(spec.filter[0], spec.filter[1]);
  const { data: roots, error: rootErr } = await rootQ;
  if (rootErr || !roots?.length) return { ok: false, error: "Yozuvlar topilmadi." };
  const rootIds = roots.map((r) => r.id as string);

  // Bog‘liq yozuvlar id'larini yig‘ish
  const touched = new Map<string, string[]>([[spec.table, rootIds]]);
  const rowsOf = new Map<string, Record<string, unknown>[]>([[spec.table, roots as Record<string, unknown>[]]]);
  for (const child of spec.children) {
    if (to === "draft" && child.direction === "up") continue;
    const parentTable = child.parent ?? spec.table;
    const parentRows = rowsOf.get(parentTable) ?? [];
    let rows: Record<string, unknown>[] = [];
    if (child.direction === "up") {
      const refIds = [...new Set(parentRows.map((r) => r[child.fk]).filter(Boolean) as string[])];
      if (refIds.length) rows = ((await db.from(child.table).select("*").in("id", refIds)).data ?? []) as Record<string, unknown>[];
    } else {
      const pIds = parentRows.map((r) => r.id as string);
      if (pIds.length) rows = ((await db.from(child.table).select("*").in(child.fk, pIds)).data ?? []) as Record<string, unknown>[];
    }
    if (rows.length) {
      rowsOf.set(child.table, rows);
      touched.set(child.table, rows.map((r) => r.id as string));
    }
  }

  // Tartib: avval bog‘liq yozuvlar, keyin asosiy (savol triggeri variant va izohni talab qiladi)
  const order = [...touched.keys()].filter((t) => t !== spec.table).concat(spec.table);
  let changed = 0;
  for (const table of order) {
    const tIds = touched.get(table)!;
    // Allaqachon shu holatdagilarni qayta yozmaymiz (keraksiz tarix yozuvlari bo‘lmasin)
    const { error, count } = await db.from(table).update(patch, { count: "exact" }).in("id", tIds).neq("status", to);
    if (error) return { ok: false, error: friendly(error.message) };
    changed += count ?? 0;
    if (TRANSLATABLE.has(table)) {
      const tr = await db.from("translations").update(patch, { count: "exact" }).eq("entity_table", table).in("entity_id", tIds).neq("status", to);
      if (tr.error) return { ok: false, error: friendly(tr.error.message) };
      changed += tr.count ?? 0;
    }
  }

  refreshAll();
  return { ok: true, message: `${rootIds.length} ta yozuv (bog‘liq yozuvlar bilan jami ${changed} ta) “${to}” holatiga o‘tkazildi.` };
}

function friendly(msg: string): string {
  if (msg.includes("korean_expert")) return "Tasdiqlashni faqat koreys tili mutaxassisi qila oladi.";
  if (msg.includes("4 ta variant")) return "Savolda 4 ta variant va 1 ta to‘g‘ri javob bo‘lishi kerak.";
  if (msg.includes("izoh")) return "Savolning umumiy izohi yo‘q.";
  if (msg.includes("row-level security") || msg.includes("42501")) return "Ruxsat yo‘q.";
  return "Saqlab bo‘lmadi: " + msg;
}

const roleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(APP_ROLES as [string, ...string[]]),
});

/** Foydalanuvchi rolini o‘zgartirish (faqat admin; o‘zini admin'likdan tushira olmaydi). */
export async function setUserRole(input: { userId: string; role: string }): Promise<AdminActionResult> {
  const parsed = roleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "So‘rov noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff" || ctx.role !== "admin") return { ok: false, error: "Rolni faqat administrator o‘zgartira oladi." };
  if (parsed.data.userId === ctx.userId && parsed.data.role !== "admin") {
    return { ok: false, error: "O‘zingizni administratorlikdan tushira olmaysiz — panelga kirish yo‘qoladi." };
  }
  const { error, count } = await ctx.supabase.from("profiles").update({ role: parsed.data.role }, { count: "exact" }).eq("id", parsed.data.userId);
  if (error) return { ok: false, error: friendly(error.message) };
  if (!count) return { ok: false, error: "Foydalanuvchi topilmadi." };
  revalidatePath("/admin/users");
  return { ok: true, message: "Rol saqlandi." };
}
