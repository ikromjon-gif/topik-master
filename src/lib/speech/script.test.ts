import { test } from "node:test";
import assert from "node:assert/strict";
import { parseScript, pitchFor } from "./script.ts";

test("ssenariy: rollar va jinsi, bo‘sh replika o‘qilmaydi", () => {
  const segs = parseScript("남자: 우산 아직 가지고 있어요?\n여자: 아, 미안해요.\n남자: ", [
    { role: "남자", gender: "male" },
    { role: "여자", gender: "female" },
  ]);
  assert.deepEqual(segs, [
    { role: "남자", gender: "male", text: "우산 아직 가지고 있어요?" },
    { role: "여자", gender: "female", text: "아, 미안해요." },
  ]);
});

test("ssenariy: speakers yo‘q bo‘lsa roldan taxmin; prefikssiz e’lon", () => {
  assert.equal(parseScript("여자: 안내 말씀 드립니다.")[0].gender, "female");
  const ann = parseScript("오늘 오후 3시부터\n대회가 열립니다.", [{ role: "여자", gender: "female" }]);
  assert.equal(ann.length, 1);
  assert.equal(ann[0].text, "오늘 오후 3시부터 대회가 열립니다.");
  assert.equal(ann[0].gender, "female");
  assert.ok(pitchFor("male") < pitchFor(null) && pitchFor(null) < pitchFor("female"));
});
