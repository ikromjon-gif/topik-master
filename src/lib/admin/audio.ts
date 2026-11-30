/** Admin panel: native audio yuklash qoidalari (toza ma'lumot, server va testlar uchun). */

export const AUDIO_MAX_BYTES = 5 * 1024 * 1024;

export const AUDIO_MIME_EXT: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
};

export const RIGHTS_LABEL = { unverified: "Huquq tasdiqlanmagan", verified: "Huquq tasdiqlangan", revoked: "Huquq bekor qilingan" } as const;
export type RightsStatus = keyof typeof RIGHTS_LABEL;

/** Yozuv manbasi bo‘la oladigan manba turlari. */
export const RECORDING_SOURCE_KINDS = ["original_recording", "licensed_third_party"] as const;

export function audioExtFor(mime: string): string | null {
  return AUDIO_MIME_EXT[mime.toLowerCase()] ?? null;
}

/**
 * Lug‘at talaffuzi uchun asset kaliti va bucket ichidagi yo‘l.
 * `AUD-V-VOC-RB-0073-lz3k9a` → `vocab/AUD-V-VOC-RB-0073-lz3k9a.mp3`
 */
export function vocabAudioKey(entryKey: string, now: number = Date.now()): string {
  const safe = entryKey.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `AUD-V-${safe}-${now.toString(36)}`;
}

export function vocabAudioPath(assetKey: string, ext: string): string {
  return `vocab/${assetKey}.${ext}`;
}

/** Fayl tekshiruvi: tur va hajm. Xato bo‘lsa o‘zbekcha xabar. */
export function validateAudioFile(mime: string, size: number): string | null {
  if (!audioExtFor(mime)) return "Faqat audio fayl: MP3, M4A, AAC, WAV, WEBM yoki OGG.";
  if (size <= 0) return "Fayl bo‘sh.";
  if (size > AUDIO_MAX_BYTES) return "Fayl 5 MB dan katta. Talaffuz uchun qisqa MP3 yetarli.";
  return null;
}
