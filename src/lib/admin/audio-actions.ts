"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { RECORDING_SOURCE_KINDS, audioExtFor, validateAudioFile, vocabAudioKey, vocabAudioPath } from "./audio";
import { statusPatch } from "./kinds";
import { getAdminContext } from "./queries";

type Fail = { ok: false; error: string };
type Ok<T = object> = { ok: true; message: string } & T;

function refresh() {
  revalidatePath("/admin/audio");
  revalidatePath("/vocabulary");
}

function friendly(msg: string): string {
  if (msg.includes("faqat admin")) return "Huquqni faqat administrator tasdiqlay oladi.";
  if (msg.includes("proof_url")) return "Huquqni tasdiqlash uchun ruxsat dalili (proof URL) kerak — manbada yoki shu yozuvda.";
  if (msg.includes("attribution_text")) return "Bu manba muallif nomini talab qiladi (attribution).";
  if (msg.includes("row-level security") || msg.includes("42501")) return "Ruxsat yo‘q.";
  return "Saqlab bo‘lmadi: " + msg;
}

const prepareSchema = z.object({
  entryKey: z.string().trim().min(1).max(40),
  sourceId: z.string().uuid(),
  mime: z.string().min(1).max(40),
  size: z.number().int(),
});

/**
 * 1-qadam: tekshiruv va bir martalik yuklash havolasi. Fayl brauzerdan to‘g‘ridan-to‘g‘ri
 * yopiq `audio` bucket'iga yuklanadi (Vercel so‘rov hajmi chekloviga tushmaydi).
 */
export async function prepareVocabAudioUpload(input: z.input<typeof prepareSchema>): Promise<Ok<{ key: string; path: string; entryId: string; uploadUrl: string }> | Fail> {
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ma’lumotlar to‘liq emas." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff") return { ok: false, error: "Bu amal faqat xodimlar uchun." };
  const { entryKey, sourceId, mime, size } = parsed.data;
  const bad = validateAudioFile(mime, size);
  if (bad) return { ok: false, error: bad };

  const db = ctx.supabase;
  const term = entryKey.trim();
  const byKey = await db.from("vocab_entries").select("id, key, term").eq("key", term.toUpperCase()).limit(1);
  const entries = byKey.data?.length ? byKey.data : (await db.from("vocab_entries").select("id, key, term").eq("term", term).limit(2)).data;
  if (!entries?.length) return { ok: false, error: "So‘z topilmadi. Kalit (masalan VOC-RB-0073) yoki koreyscha so‘zni aniq yozing." };
  if (entries.length > 1) return { ok: false, error: "Bu so‘z bir nechta ma’noda bor — kalitini yozing (masalan VOC-RB-0073)." };
  const entry = entries[0] as { id: string; key: string };

  const { data: source } = await db.from("sources").select("id, kind").eq("id", sourceId).maybeSingle();
  if (!source || !(RECORDING_SOURCE_KINDS as readonly string[]).includes(source.kind)) return { ok: false, error: "Manba yozuv manbasi emas." };

  const key = vocabAudioKey(entry.key);
  const path = vocabAudioPath(key, audioExtFor(mime)!);
  const { data, error } = await db.storage.from("audio").createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Yuklash havolasini olib bo‘lmadi: " + (error?.message ?? "noma’lum") };
  return { ok: true, message: "", key, path, entryId: entry.id, uploadUrl: data.signedUrl };
}

const registerSchema = z.object({
  key: z.string().regex(/^AUD-V-[A-Z0-9-]+-[a-z0-9]+$/),
  path: z.string().regex(/^vocab\/AUD-V-[A-Z0-9-]+-[a-z0-9]+\.[a-z0-9]+$/),
  entryId: z.string().uuid(),
  sourceId: z.string().uuid(),
  mime: z.string(),
  durationMs: z.number().int().positive().max(600_000).nullable(),
  proofUrl: z.string().trim().max(500).nullable(),
});

/** 2-qadam: fayl bucket'da borligini tekshirib, audio_assets va audio_links yozuvlarini yaratish. */
export async function registerVocabAudio(input: z.input<typeof registerSchema>): Promise<Ok | Fail> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ma’lumotlar noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff") return { ok: false, error: "Bu amal faqat xodimlar uchun." };
  const { key, path, entryId, sourceId, mime, durationMs, proofUrl } = parsed.data;
  const db = ctx.supabase;

  // Fayl haqiqatan yuklanganmi (yo‘q bo‘lsa Supabase xato qaytaradi)
  const probe = await db.storage.from("audio").createSignedUrl(path, 60);
  if (probe.error) return { ok: false, error: "Fayl bucket'da topilmadi — yuklash tugamagan bo‘lishi mumkin." };

  const { data: source } = await db.from("sources").select("kind").eq("id", sourceId).maybeSingle();
  const { data: asset, error } = await db
    .from("audio_assets")
    .insert({
      key,
      source_id: sourceId,
      storage_path: `audio/${path}`,
      mime,
      duration_ms: durationMs,
      provider: source?.kind === "original_recording" ? "native_recording" : "licensed_file",
      proof_url: proofUrl || null,
    })
    .select("id")
    .single();
  if (error || !asset) return { ok: false, error: friendly(error?.message ?? "noma’lum") };

  const link = await db.from("audio_links").insert({ asset_id: asset.id, entity_table: "vocab_entries", entity_id: entryId, purpose: "pronunciation" });
  if (link.error) return { ok: false, error: friendly(link.error.message) };
  refresh();
  return { ok: true, message: `${key} yuklandi. Endi huquqni tasdiqlang va “Ko‘rib chiqildi” qiling — shundan keyin o‘quvchiga chiqadi.` };
}

const idSchema = z.object({ assetId: z.string().uuid() });

/** Huquqni tasdiqlash: faqat admin (DB triggeri ham tekshiradi: dalil, atributsiya). */
export async function verifyAudioRights(input: { assetId: string }): Promise<Ok | Fail> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "So‘rov noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff" || ctx.role !== "admin") return { ok: false, error: "Huquqni faqat administrator tasdiqlay oladi." };
  const { error } = await ctx.supabase
    .from("audio_assets")
    .update({ rights_status: "verified", rights_verified_by: ctx.userId })
    .eq("id", parsed.data.assetId);
  if (error) return { ok: false, error: friendly(error.message) };
  refresh();
  return { ok: true, message: "Huquq tasdiqlandi." };
}

const statusSchema = z.object({ assetId: z.string().uuid(), to: z.enum(["draft", "reviewed"]) });

/** Sifat: talaffuz to‘g‘ri va toza eshitiladi (xodimlar). */
export async function setAudioStatus(input: { assetId: string; to: "draft" | "reviewed" }): Promise<Ok | Fail> {
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "So‘rov noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff") return { ok: false, error: "Bu amal faqat xodimlar uchun." };
  const { error } = await ctx.supabase.from("audio_assets").update(statusPatch(parsed.data.to, ctx.userId)).eq("id", parsed.data.assetId);
  if (error) return { ok: false, error: friendly(error.message) };
  refresh();
  return { ok: true, message: parsed.data.to === "reviewed" ? "Sifat tasdiqlandi." : "Qoralamaga qaytarildi." };
}

/** O‘chirish: yozuv va fayl (faqat admin). */
export async function deleteAudio(input: { assetId: string }): Promise<Ok | Fail> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "So‘rov noto‘g‘ri." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff" || ctx.role !== "admin") return { ok: false, error: "O‘chirishni faqat administrator qila oladi." };
  const { data: asset } = await ctx.supabase.from("audio_assets").select("storage_path").eq("id", parsed.data.assetId).maybeSingle();
  if (!asset) return { ok: false, error: "Yozuv topilmadi." };
  const { error } = await ctx.supabase.from("audio_assets").delete().eq("id", parsed.data.assetId);
  if (error) return { ok: false, error: friendly(error.message) };
  await ctx.supabase.storage.from("audio").remove([String(asset.storage_path).replace(/^audio\//, "")]);
  refresh();
  return { ok: true, message: "O‘chirildi." };
}

const sourceSchema = z.object({
  kind: z.enum(RECORDING_SOURCE_KINDS),
  name: z.string().trim().min(2).max(120),
  holder: z.string().trim().max(120).optional().default(""),
  license: z.string().trim().min(2).max(200),
  proofUrl: z.string().trim().max(500).optional().default(""),
  attributionText: z.string().trim().max(200).optional().default(""),
  commercialUse: z.boolean(),
  redistributionAllowed: z.boolean(),
  licenseStatus: z.enum(["pending", "granted"]),
});

/** Yangi yozuv manbasi (ovoz egasi bilan shartnoma yoki litsenziya) — faqat admin. */
export async function createRecordingSource(input: z.input<typeof sourceSchema>): Promise<Ok | Fail> {
  const parsed = sourceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Nom va litsenziya maydonlari majburiy." };
  const ctx = await getAdminContext();
  if (ctx.state !== "staff" || ctx.role !== "admin") return { ok: false, error: "Manbani faqat administrator qo‘sha oladi." };
  const d = parsed.data;
  const prefix = d.kind === "original_recording" ? "SRC-VT" : "SRC-LIC";
  const key = `${prefix}-${Date.now().toString(36).toUpperCase()}`;
  const { error } = await ctx.supabase.from("sources").insert({
    key,
    kind: d.kind,
    name: d.name,
    holder: d.holder || null,
    license: d.license,
    proof_url: d.proofUrl || null,
    attribution_required: Boolean(d.attributionText),
    attribution_text: d.attributionText || null,
    commercial_use: d.commercialUse,
    redistribution_allowed: d.redistributionAllowed,
    license_status: d.licenseStatus,
  });
  if (error) return { ok: false, error: friendly(error.message) };
  refresh();
  return { ok: true, message: `Manba qo‘shildi (${key}).` };
}
