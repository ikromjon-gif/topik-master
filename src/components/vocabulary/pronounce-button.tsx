"use client";

import { useEffect, useRef, useState } from "react";
import { VolumeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

type Voice = SpeechSynthesisVoice | null;

/** Qurilmadagi koreyscha ovozni topadi (ovozlar ba’zi brauzerlarda kechikib yuklanadi). */
function useKoreanVoice(enabled: boolean): { ready: boolean; voice: Voice } {
  const [state, setState] = useState<{ ready: boolean; voice: Voice }>({ ready: false, voice: null });
  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState({ ready: true, voice: null });
      return;
    }
    const synth = window.speechSynthesis;
    const pick = () => {
      const voices = synth.getVoices();
      if (voices.length === 0) return false;
      const ko = voices.filter((v) => v.lang?.toLowerCase().replace("_", "-").startsWith("ko"));
      // Mahalliy (offline) ovoz afzal: tezroq va tarmoqqa bog‘liq emas
      setState({ ready: true, voice: ko.find((v) => v.localService) ?? ko[0] ?? null });
      return true;
    };
    if (pick()) return;
    synth.addEventListener("voiceschanged", pick);
    // Ba’zi brauzerlar voiceschanged chiqarmaydi: 1,5 soniyadan keyin yakuniy tekshiruv
    const t = window.setTimeout(() => {
      if (!pick()) setState({ ready: true, voice: null });
    }, 1500);
    return () => {
      synth.removeEventListener("voiceschanged", pick);
      window.clearTimeout(t);
    };
  }, [enabled]);
  return state;
}

/**
 * Talaffuz tugmasi.
 *  - `audioUrl` bo‘lsa: huquqi tasdiqlangan native yozuv chalinadi.
 *  - bo‘lmasa: qurilmaning koreyscha sintez ovozi (fayl saqlanmaydi), "Sintez" deb belgilanadi.
 *  - qurilmada koreyscha ovoz bo‘lmasa, tugma ko‘rsatilmaydi.
 */
export function PronounceButton({
  text,
  audioUrl = null,
  size = "md",
  className,
}: {
  text: string;
  audioUrl?: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const native = Boolean(audioUrl);
  const { ready, voice } = useKoreanVoice(!native);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      audioRef.current?.pause();
      if (!native && typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (!native && (!ready || !voice)) return null;

  function play() {
    if (native && audioUrl) {
      const el = audioRef.current ?? new Audio(audioUrl);
      audioRef.current = el;
      el.currentTime = 0;
      el.onended = () => setPlaying(false);
      el.onerror = () => setPlaying(false);
      setPlaying(true);
      void el.play().catch(() => setPlaying(false));
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    if (voice) u.voice = voice;
    u.rate = 0.9;
    u.onend = () => setPlaying(false);
    u.onerror = () => setPlaying(false);
    setPlaying(true);
    synth.speak(u);
  }

  const label = native ? `${text} — talaffuzni tinglash` : `${text} — talaffuzni tinglash (sintez ovoz)`;

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={play}
        aria-label={label}
        title={native ? "Native talaffuz" : "Qurilmaning sintez ovozi — native yozuv emas"}
        data-audio-source={native ? "native" : "synthetic"}
        className={cn(
          "inline-grid shrink-0 place-items-center rounded-full text-primary transition-colors hover:bg-primary-soft",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          size === "sm" ? "size-7 [&_svg]:size-4" : "size-9 [&_svg]:size-5",
          playing && "bg-primary-soft",
        )}
      >
        <VolumeIcon />
      </button>
      {!native && size === "md" && <span className="text-xs text-muted">Sintez</span>}
    </span>
  );
}
