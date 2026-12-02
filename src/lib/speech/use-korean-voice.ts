"use client";

import { useEffect, useState } from "react";

export type KoreanVoice = { ready: boolean; voice: SpeechSynthesisVoice | null };

/** Qurilmadagi koreyscha ovozni topadi (ovozlar ba’zi brauzerlarda kechikib yuklanadi). */
export function useKoreanVoice(enabled = true): KoreanVoice {
  const [state, setState] = useState<KoreanVoice>({ ready: false, voice: null });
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
