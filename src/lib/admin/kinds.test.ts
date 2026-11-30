import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, KIND_KEYS, TRANSLATABLE, allowedTargets, isStaff, statusPatch } from "./kinds.ts";

test("admin: rollar bo‘yicha ruxsat etilgan holatlar (DB triggerlari bilan bir xil)", () => {
  assert.deepEqual(allowedTargets("learner"), []);
  assert.deepEqual(allowedTargets(null), []);
  assert.deepEqual(allowedTargets("editor"), ["draft", "reviewed"]);
  assert.deepEqual(allowedTargets("admin"), ["draft", "reviewed"]);
  assert.deepEqual(allowedTargets("korean_expert"), ["draft", "reviewed", "verified"]);
  assert.equal(isStaff("learner"), false);
  assert.equal(isStaff("editor"), true);
});

test("admin: status yozuvi joriy foydalanuvchini ko‘rib chiquvchi qiladi", () => {
  assert.deepEqual(statusPatch("draft", "u1"), { status: "draft" });
  assert.deepEqual(statusPatch("reviewed", "u1"), { status: "reviewed", reviewed_by: "u1" });
  assert.deepEqual(statusPatch("verified", "u1"), { status: "verified", reviewed_by: "u1", verified_by: "u1" });
});

test("admin: bog‘liq jadvallar to‘g‘ri zanjirlangan", () => {
  for (const k of KIND_KEYS) {
    const spec = KINDS[k];
    const known = new Set([spec.table]);
    for (const c of spec.children) {
      // ota jadval avval keladi (bitta o‘tishda yig‘iladi)
      assert.ok(known.has(c.parent ?? spec.table), `${k}: ${c.table} otasi ${c.parent} oldinroq bo‘lishi kerak`);
      known.add(c.table);
    }
  }
  assert.ok(TRANSLATABLE.has("grammar_examples") && !TRANSLATABLE.has("explanations"));
  assert.deepEqual(KINDS.reading.filter, ["section", "reading"]);
});
