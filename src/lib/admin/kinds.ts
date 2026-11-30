/**
 * Admin panel: kontent turlari va status o‘zgarganda birga yangilanadigan
 * bog‘liq yozuvlar. Toza ma'lumot — server kodi va testlar shu yerdan o‘qiydi.
 */

export type ContentStatus = "draft" | "reviewed" | "verified";
export type StaffRole = "editor" | "korean_expert" | "admin";
export type AppRole = "learner" | StaffRole;

export const CONTENT_STATUSES: ContentStatus[] = ["draft", "reviewed", "verified"];
export const APP_ROLES: AppRole[] = ["learner", "editor", "korean_expert", "admin"];

export const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: "Qoralama",
  reviewed: "Ko‘rib chiqilgan",
  verified: "Mutaxassis tasdiqlagan",
};

export const ROLE_LABEL: Record<AppRole, string> = {
  learner: "O‘quvchi",
  editor: "Muharrir",
  korean_expert: "Koreys tili mutaxassisi",
  admin: "Administrator",
};

/** Bog‘liq jadval: `fk` ustuni asosiy yozuvga (yoki boshqa bog‘liq yozuvga) ishora qiladi. */
export type ChildSpec = {
  table: string;
  /** Shu jadvaldagi ustun, qiymati ota yozuv id'si */
  fk: string;
  /** Ota: asosiy jadval (undefined) yoki boshqa bog‘liq jadval */
  parent?: string;
  /**
   * `up`: ota yozuv shu jadvalga ishora qiladi (masalan questions.passage_id → passages.id).
   * Bunda `fk` — otadagi ustun nomi.
   */
  direction?: "down" | "up";
};

export type KindSpec = {
  key: KindKey;
  label: string;
  table: string;
  /** Ro‘yxatda ko‘rsatiladigan ustunlar */
  select: string;
  /** Sarlavha uchun ustun */
  titleColumn: string;
  /** Qo‘shimcha ustun (masalan daraja yoki bo‘lim) */
  metaColumn?: string;
  /** Ro‘yxat uchun qo‘shimcha filtr: [ustun, qiymat] */
  filter?: [string, string];
  order: string;
  children: ChildSpec[];
};

export type KindKey = "plan" | "vocab" | "grammar" | "reading" | "listening" | "writing";

export const KINDS: Record<KindKey, KindSpec> = {
  plan: {
    key: "plan",
    label: "45 kunlik reja",
    table: "plan_templates",
    select: "id, key, status, authored_by, title, total_days, updated_at",
    titleColumn: "title",
    metaColumn: "total_days",
    order: "key",
    children: [{ table: "plan_template_tasks", fk: "template_id" }],
  },
  vocab: {
    key: "vocab",
    label: "Lug‘at",
    table: "vocab_entries",
    select: "id, key, status, authored_by, term, level, updated_at",
    titleColumn: "term",
    metaColumn: "level",
    order: "key",
    children: [{ table: "vocab_examples", fk: "entry_id" }],
  },
  grammar: {
    key: "grammar",
    label: "Grammatika",
    table: "grammar_points",
    select: "id, key, status, authored_by, pattern, level, updated_at",
    titleColumn: "pattern",
    metaColumn: "level",
    order: "key",
    children: [{ table: "grammar_examples", fk: "point_id" }],
  },
  reading: {
    key: "reading",
    label: "O‘qish savollari",
    table: "questions",
    select: "id, key, status, authored_by, prompt_ko, stem_ko, number_slot, updated_at",
    titleColumn: "prompt_ko",
    metaColumn: "number_slot",
    filter: ["section", "reading"],
    order: "key",
    children: [
      { table: "question_options", fk: "question_id" },
      { table: "explanations", fk: "question_id" },
      { table: "passages", fk: "passage_id", direction: "up" },
    ],
  },
  listening: {
    key: "listening",
    label: "Tinglash savollari",
    table: "questions",
    select: "id, key, status, authored_by, prompt_ko, stem_ko, number_slot, updated_at",
    titleColumn: "stem_ko",
    metaColumn: "number_slot",
    filter: ["section", "listening"],
    order: "key",
    children: [
      { table: "question_options", fk: "question_id" },
      { table: "explanations", fk: "question_id" },
      { table: "passages", fk: "passage_id", direction: "up" },
    ],
  },
  writing: {
    key: "writing",
    label: "Yozish topshiriqlari",
    table: "writing_tasks",
    select: "id, key, status, authored_by, prompt_ko, task_no, updated_at",
    titleColumn: "prompt_ko",
    metaColumn: "task_no",
    order: "key",
    children: [
      { table: "model_answers", fk: "writing_task_id" },
      { table: "rubrics", fk: "rubric_id", direction: "up" },
      { table: "rubric_criteria", fk: "rubric_id", parent: "rubrics" },
    ],
  },
};

export const KIND_KEYS = Object.keys(KINDS) as KindKey[];

/** Tarjimalari bo‘lishi mumkin bo‘lgan jadvallar (translations.entity_table) */
export const TRANSLATABLE = new Set([
  "vocab_entries", "vocab_examples", "grammar_points", "grammar_examples", "grammar_relations",
  "passages", "questions", "question_options", "writing_tasks", "rubric_criteria", "model_answers",
]);

export function isKindKey(v: unknown): v is KindKey {
  return typeof v === "string" && v in KINDS;
}

export function isStaff(role: AppRole | null | undefined): role is StaffRole {
  return role === "editor" || role === "korean_expert" || role === "admin";
}

/** Qaysi rol qaysi statusga o‘tkaza oladi (DB triggerlari bilan bir xil qoida). */
export function allowedTargets(role: AppRole | null | undefined): ContentStatus[] {
  if (role === "korean_expert") return ["draft", "reviewed", "verified"];
  if (role === "editor" || role === "admin") return ["draft", "reviewed"];
  return [];
}

/**
 * Status yozuvining maydonlari. DB triggeri `reviewed_by`/`verified_by` ni joriy
 * foydalanuvchi bo‘lishini talab qiladi va draft'da ularni o‘zi tozalaydi.
 */
export function statusPatch(to: ContentStatus, userId: string): Record<string, string | null> {
  if (to === "draft") return { status: "draft" };
  if (to === "reviewed") return { status: "reviewed", reviewed_by: userId };
  return { status: "verified", reviewed_by: userId, verified_by: userId };
}
