"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import { AUDIO_MAX_BYTES, validateAudioFile } from "@/lib/admin/audio";
import {
  createRecordingSource,
  deleteAudio,
  prepareVocabAudioUpload,
  registerVocabAudio,
  setAudioStatus,
  verifyAudioRights,
} from "@/lib/admin/audio-actions";
import { cn } from "@/lib/cn";

const field =
  "h-10 w-full rounded-control border border-border bg-surface px-3 text-body text-foreground focus:border-primary focus:ring-3 focus:ring-primary/20 focus:outline-none";
const labelCls = "text-caption font-medium text-foreground";

function Status({ msg, pending, pendingText = "Saqlanmoqda…" }: { msg: { ok: boolean; text: string } | null; pending: boolean; pendingText?: string }) {
  return (
    <p aria-live="polite" className={cn("min-h-5 text-caption", pending ? "text-muted" : msg?.ok ? "text-success" : "text-danger")}>
      {pending ? pendingText : msg?.text}
    </p>
  );
}

/** Fayl davomiyligi (ms) — brauzer o‘qiy olmasa null. */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) && a.duration > 0 ? Math.round(a.duration * 1000) : null);
    a.onerror = () => done(null);
    setTimeout(() => done(null), 3000);
    a.src = url;
  });
}

export function AudioUploadForm({ sources }: { sources: { id: string; name: string; license_status: string }[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    const entryKey = String(fd.get("entryKey") ?? "");
    const sourceId = String(fd.get("sourceId") ?? "");
    const proofUrl = String(fd.get("proofUrl") ?? "").trim() || null;
    if (!(file instanceof File) || file.size === 0) return setMsg({ ok: false, text: "Audio faylni tanlang." });
    const bad = validateAudioFile(file.type, file.size);
    if (bad) return setMsg({ ok: false, text: bad });
    setMsg(null);
    startTransition(async () => {
      setStep("Tekshirilmoqda…");
      const prep = await prepareVocabAudioUpload({ entryKey, sourceId, mime: file.type, size: file.size });
      if (!prep.ok) return setMsg({ ok: false, text: prep.error });
      setStep("Yuklanmoqda…");
      const body = new FormData();
      body.append("cacheControl", "3600");
      body.append("", file);
      // Imzolangan havola tokeni yetarli; ochiq (publishable) kalit API gateway uchun
      const headers: Record<string, string> = { "x-upsert": "false" };
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (anon) headers.apikey = anon;
      const res = await fetch(prep.uploadUrl, { method: "PUT", body, headers }).catch(() => null);
      if (!res || !res.ok) return setMsg({ ok: false, text: "Faylni yuklab bo‘lmadi. Internet aloqasini tekshirib, qayta urining." });
      setStep("Saqlanmoqda…");
      const durationMs = await readDuration(file);
      const reg = await registerVocabAudio({ key: prep.key, path: prep.path, entryId: prep.entryId, sourceId, mime: file.type, durationMs, proofUrl });
      if (!reg.ok) return setMsg({ ok: false, text: reg.error });
      setMsg({ ok: true, text: reg.message });
      formRef.current?.reset();
      router.refresh();
    });
  }

  if (sources.length === 0) {
    return <p className="text-caption text-muted">Avval yozuv manbasini qo‘shing (pastda) — ovoz egasi bilan shartnoma yoki litsenziya.</p>;
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="au-entry" className={labelCls}>So‘z (kalit yoki koreyscha)</label>
        <input id="au-entry" name="entryKey" required placeholder="VOC-RB-0073 yoki 실시하다" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="au-source" className={labelCls}>Yozuv manbasi</label>
        <select id="au-source" name="sourceId" required className={field} defaultValue="">
          <option value="" disabled>Tanlang</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}{s.license_status !== "granted" ? " (litsenziya berilmagan)" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="au-file" className={labelCls}>Audio fayl (≤ {AUDIO_MAX_BYTES / 1024 / 1024} MB)</label>
        <input id="au-file" name="file" type="file" accept="audio/*" required className="text-caption text-foreground file:mr-3 file:rounded-control file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:font-semibold file:text-primary-soft-foreground" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="au-proof" className={labelCls}>Shu fayl uchun ruxsat dalili (ixtiyoriy)</label>
        <input id="au-proof" name="proofUrl" placeholder="legal/... yoki https://…" className={field} />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <button type="submit" disabled={pending} className={buttonClasses({ className: "self-start" })}>Yuklash</button>
        <Status msg={msg} pending={pending} pendingText={step} />
      </div>
    </form>
  );
}

export function AudioRowActions({ assetId, assetKey, status, rights, isAdmin }: { assetId: string; assetKey: string; status: string; rights: string; isAdmin: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function run(fn: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>) {
    setMsg(null);
    startTransition(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1.5">
        {isAdmin && rights !== "verified" && (
          <button type="button" disabled={pending} onClick={() => run(() => verifyAudioRights({ assetId }))} aria-label={`${assetKey}: huquqni tasdiqlash`} className={buttonClasses({ size: "sm", variant: "secondary" })}>
            Huquqni tasdiqlash
          </button>
        )}
        {status === "draft" ? (
          <button type="button" disabled={pending} onClick={() => run(() => setAudioStatus({ assetId, to: "reviewed" }))} aria-label={`${assetKey}: ko‘rib chiqildi`} className={buttonClasses({ size: "sm", variant: "secondary" })}>
            Ko‘rib chiqildi
          </button>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(() => setAudioStatus({ assetId, to: "draft" }))} aria-label={`${assetKey}: qoralamaga qaytarish`} className={buttonClasses({ size: "sm", variant: "ghost" })}>
            Qoralamaga
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`${assetKey} yozuvi va fayli o‘chirilsinmi?`)) run(() => deleteAudio({ assetId }));
            }}
            aria-label={`${assetKey}: o‘chirish`}
            className={buttonClasses({ size: "sm", variant: "ghost", className: "text-danger" })}
          >
            O‘chirish
          </button>
        )}
      </div>
      <span aria-live="polite" className={cn("text-xs", msg?.ok ? "text-success" : "text-danger")}>{pending ? "…" : msg?.text}</span>
    </div>
  );
}

export function SourceForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await createRecordingSource({
        kind: fd.get("kind") === "licensed_third_party" ? "licensed_third_party" : "original_recording",
        name: String(fd.get("name") ?? ""),
        holder: String(fd.get("holder") ?? ""),
        license: String(fd.get("license") ?? ""),
        proofUrl: String(fd.get("proofUrl") ?? ""),
        attributionText: String(fd.get("attributionText") ?? ""),
        commercialUse: fd.get("commercialUse") === "on",
        redistributionAllowed: fd.get("redistributionAllowed") === "on",
        licenseStatus: fd.get("licenseStatus") === "granted" ? "granted" : "pending",
      });
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) {
        formRef.current?.reset();
        router.refresh();
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-kind" className={labelCls}>Turi</label>
        <select id="src-kind" name="kind" className={field}>
          <option value="original_recording">Sabaq uchun native yozuv (ovoz egasi bilan shartnoma)</option>
          <option value="licensed_third_party">Litsenziyalangan tashqi audio</option>
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-name" className={labelCls}>Nomi</label>
        <input id="src-name" name="name" required placeholder="Native ovoz yozuvi — Kim Minji" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-holder" className={labelCls}>Huquq egasi</label>
        <input id="src-holder" name="holder" placeholder="Ovoz egasi yoki tashkilot" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-license" className={labelCls}>Litsenziya / shartnoma</label>
        <input id="src-license" name="license" required placeholder="Ovoz huquqi shartnomasi, 2026-12-01" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-proof" className={labelCls}>Ruxsat dalili (proof URL)</label>
        <input id="src-proof" name="proofUrl" placeholder="legal/vt/kim-minji.pdf" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="src-attr" className={labelCls}>Muallif nomi (ko‘rsatilishi kerak bo‘lsa)</label>
        <input id="src-attr" name="attributionText" placeholder="Ovoz: Kim Minji" className={field} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 md:col-span-2">
        <label className="inline-flex items-center gap-2 text-caption text-foreground"><input type="checkbox" name="commercialUse" defaultChecked className="size-4" /> Tijoriy foydalanish mumkin</label>
        <label className="inline-flex items-center gap-2 text-caption text-foreground"><input type="checkbox" name="redistributionAllowed" defaultChecked className="size-4" /> Platformada tarqatish mumkin</label>
        <label className="inline-flex items-center gap-2 text-caption text-foreground">
          <span>Holati:</span>
          <select name="licenseStatus" aria-label="Litsenziya holati" className="h-8 rounded-control border border-border bg-surface px-2 text-caption">
            <option value="granted">Ruxsat berilgan</option>
            <option value="pending">Kutilmoqda</option>
          </select>
        </label>
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <button type="submit" disabled={pending} className={buttonClasses({ variant: "outline", className: "self-start" })}>Manba qo‘shish</button>
        <Status msg={msg} pending={pending} />
      </div>
    </form>
  );
}
