"use client";

import { useEffect, useRef, useState } from "react";
import { HeadphonesIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { parseScript, pitchFor, type Gender } from "@/lib/speech/script";
import { useKoreanVoice } from "@/lib/speech/use-korean-voice";

/**
 * Tinglash savoli uchun ovoz.
 *  - Huquqi tasdiqlangan native yozuv bo‘lsa — audio pleer.
 *  - Bo‘lmasa — ssenariy qurilmaning koreyscha sintez ovozida rollar bo‘yicha o‘qiladi
 *    (erkak/ayol ovoz balandligi bilan ajratiladi), "Sintez ovoz" deb belgilanadi.
 *  - Qurilmada koreyscha ovoz bo‘lmasa — ssenariyni o‘qib chiqish imkoniyati.
 */
export function ListeningPlayer({
  audioUrl,
  script,
  speakers,
  questionLabel,
}: {
  audioUrl: string | null;
  script: string;
  speakers: { role: string; gender: Gender }[];
  questionLabel: string;
}) {
  const native = Boolean(audioUrl);
  const { ready, voice } = useKoreanVoice(!native);
  const [state, setState] = useState<"idle" | "playing">("idle");
  const [showScript, setShowScript] = useState(false);
  const runId = useRef(0);

  useEffect(
    () => () => {
      runId.current += 1;
      if (!native && typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    [native],
  );

  if (native && audioUrl) {
    return (
      <audio controls preload="none" src={audioUrl} className="mb-3 w-full" aria-label={`${questionLabel}: audio`}>
        Brauzeringiz audio pleerni qo‘llab-quvvatlamaydi.
      </audio>
    );
  }

  if (!ready) return <div className="mb-3 h-11" aria-hidden="true" />;

  if (!voice) {
    return (
      <div className="mb-3 rounded-control border border-warning/40 bg-warning-soft p-3 text-caption text-foreground">
        <p>Qurilmangizda koreyscha ovoz topilmadi, native yozuv esa hali tayyorlanmoqda.</p>
        <button type="button" onClick={() => setShowScript((v) => !v)} aria-expanded={showScript} className="mt-1 font-semibold text-primary hover:underline">
          {showScript ? "Ssenariyni yashirish" : "Ssenariyni o‘qib chiqish"}
        </button>
        {showScript && (
          <p lang="ko" className="mt-2 whitespace-pre-line text-body">
            {script}
          </p>
        )}
      </div>
    );
  }

  function play() {
    const synth = window.speechSynthesis;
    synth.cancel();
    const id = ++runId.current;
    const segs = parseScript(script, speakers);
    if (segs.length === 0) return;
    setState("playing");
    let i = 0;
    const next = () => {
      if (id !== runId.current) return;
      if (i >= segs.length) return setState("idle");
      const seg = segs[i++];
      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = "ko-KR";
      if (voice) u.voice = voice;
      u.rate = 0.92;
      u.pitch = pitchFor(seg.gender);
      u.onend = () => window.setTimeout(next, 350);
      u.onerror = () => setState("idle");
      synth.speak(u);
    };
    next();
  }

  function stop() {
    runId.current += 1;
    window.speechSynthesis.cancel();
    setState("idle");
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-control bg-surface-muted p-3">
      <button
        type="button"
        onClick={state === "playing" ? stop : play}
        data-audio-source="synthetic"
        aria-label={`${questionLabel}: ${state === "playing" ? "to‘xtatish" : "tinglash (sintez ovoz)"}`}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-control px-4 text-caption font-semibold transition-colors",
          "bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        )}
      >
        <HeadphonesIcon className="size-4" />
        {state === "playing" ? "To‘xtatish" : "Tinglash"}
      </button>
      <span className="text-xs text-muted">Sintez ovoz — native yozuv tayyorlanmoqda. Qayta tinglash mumkin.</span>
    </div>
  );
}
