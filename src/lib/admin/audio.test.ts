import { test } from "node:test";
import assert from "node:assert/strict";
import { AUDIO_MAX_BYTES, audioExtFor, validateAudioFile, vocabAudioKey, vocabAudioPath } from "./audio.ts";

test("audio: fayl turi va hajmi tekshiriladi", () => {
  assert.equal(validateAudioFile("audio/mpeg", 1000), null);
  assert.equal(validateAudioFile("audio/x-m4a", AUDIO_MAX_BYTES), null);
  assert.match(validateAudioFile("text/plain", 10) ?? "", /Faqat audio/);
  assert.match(validateAudioFile("audio/mpeg", 0) ?? "", /bo‘sh/);
  assert.match(validateAudioFile("audio/wav", AUDIO_MAX_BYTES + 1) ?? "", /5 MB/);
  assert.equal(audioExtFor("AUDIO/MPEG"), "mp3");
});

test("audio: kalit va yo‘l RECORDING-PLAN nomlashiga mos", () => {
  const key = vocabAudioKey("voc-rb-0073", 1_700_000_000_000);
  assert.match(key, /^AUD-V-VOC-RB-0073-[a-z0-9]+$/);
  assert.equal(vocabAudioPath(key, "mp3"), `vocab/${key}.mp3`);
  assert.equal(vocabAudioKey("VOC/../x", 1).startsWith("AUD-V-VOCX-"), true);
});
