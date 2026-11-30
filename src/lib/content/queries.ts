import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * O‘quv kontenti so‘rovlari. RLS o‘quvchiga faqat nashr qilingan
 * (reviewed/verified + manba granted) yozuvlarni qaytaradi; editor va
 * mutaxassislar draft'larni ham ko‘radi (ular uchun status belgisi chiqadi).
 */
export type ContentStatus = "draft" | "reviewed" | "verified";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export type VocabItem = {
  id: string;
  key: string;
  term: string;
  pos: string | null;
  level: number | null;
  status: ContentStatus;
  topic: { key: string; name_uz: string; name_ko: string } | null;
  attribution: string | null;
  meaning: { text: string; status: ContentStatus } | null;
  examples: { id: string; ko: string; uz: string | null; status: ContentStatus }[];
  /** Huquqi tasdiqlangan native talaffuz yozuvi (qisqa muddatli signed URL) */
  audio: { url: string; attribution: string | null } | null;
};

/**
 * Lug‘at yozuvlari uchun talaffuz audiosi: audio_links (pronunciation) →
 * publishable_audio_assets (huquq va sifat shartlari) → signed URL (1 soat).
 * Huquqi tasdiqlanmagan audio bu yerga umuman kelmaydi.
 */
export async function getPronunciationAudio(
  supabase: SupabaseClient,
  entryIds: string[],
): Promise<Map<string, { url: string; attribution: string | null }>> {
  const out = new Map<string, { url: string; attribution: string | null }>();
  if (entryIds.length === 0) return out;
  const { data: links } = await supabase
    .from("audio_links")
    .select("asset_id, entity_id, sort")
    .eq("entity_table", "vocab_entries")
    .eq("purpose", "pronunciation")
    .in("entity_id", entryIds)
    .order("sort");
  const linkRows = (links ?? []) as { asset_id: string; entity_id: string }[];
  if (linkRows.length === 0) return out;
  const { data: assets } = await supabase
    .from("publishable_audio_assets")
    .select("id, storage_path, attribution_text")
    .in("id", [...new Set(linkRows.map((l) => l.asset_id))]);
  const aMap = new Map(((assets ?? []) as { id: string; storage_path: string; attribution_text: string | null }[]).map((a) => [a.id, a]));
  // Har bir so‘z uchun birinchi nashr qilinadigan yozuv
  const chosen = new Map<string, { path: string; attribution: string | null }>();
  for (const l of linkRows) {
    const a = aMap.get(l.asset_id);
    if (a && !chosen.has(l.entity_id)) chosen.set(l.entity_id, { path: a.storage_path.replace(/^audio\//, ""), attribution: a.attribution_text });
  }
  if (chosen.size === 0) return out;
  const paths = [...new Set([...chosen.values()].map((c) => c.path))];
  const { data: signed } = await supabase.storage.from("audio").createSignedUrls(paths, 60 * 60);
  const urlByPath = new Map((signed ?? []).filter((x) => x.signedUrl && !x.error).map((x) => [x.path, x.signedUrl]));
  for (const [entryId, c] of chosen) {
    const url = urlByPath.get(c.path);
    if (url) out.set(entryId, { url, attribution: c.attribution });
  }
  return out;
}

export async function getTopics(supabase: SupabaseClient) {
  const { data } = await supabase.from("topics").select("key, name_uz, name_ko, sort").order("sort");
  return (data ?? []) as { key: string; name_uz: string; name_ko: string; sort: number }[];
}

export async function getVocabulary(
  supabase: SupabaseClient,
  opts: { topic?: string; q?: string; part?: number; parts?: number; limit?: number } = {},
): Promise<{ items: VocabItem[]; total: number }> {
  // Mavzu bo‘yicha filtrlashda `!inner`: mavzusi mos kelmagan yozuvlar chiqarib tashlanadi
  const topicRel = opts.topic ? "topic:topics!inner(key, name_uz, name_ko)" : "topic:topics(key, name_uz, name_ko)";
  let query = supabase
    .from("vocab_entries")
    .select(
      `id, key, term, pos, level, status, ${topicRel}, source:sources(attribution_required, attribution_text), examples:vocab_examples(id, sentence_ko, sort, status)`,
    )
    .order("key");
  if (opts.topic) query = query.eq("topic.key", opts.topic);
  if (opts.q) query = query.ilike("term", `%${opts.q.replace(/[%_,()]/g, "")}%`);

  const { data, error } = await query;
  if (error || !data) return { items: [], total: 0 };

  type Row = {
    id: string; key: string; term: string; pos: string | null; level: number | null; status: ContentStatus;
    topic: One<{ key: string; name_uz: string; name_ko: string }>;
    source: One<{ attribution_required: boolean; attribution_text: string | null }>;
    examples: { id: string; sentence_ko: string; sort: number; status: ContentStatus }[] | null;
  };
  let rows = data as unknown as Row[];

  // Reja topshirig‘idagi "N-qism": mavzu yozuvlarini teng bo‘laklarga bo‘lish
  if (opts.topic && opts.part && opts.parts) {
    const size = Math.ceil(rows.length / opts.parts);
    rows = rows.slice((opts.part - 1) * size, opts.part * size);
  }
  const total = rows.length;
  if (opts.limit) rows = rows.slice(0, opts.limit);

  const entryIds = rows.map((r) => r.id);
  const exampleIds = rows.flatMap((r) => (r.examples ?? []).map((e) => e.id));
  const [meanings, exTr, audio] = await Promise.all([
    entryIds.length
      ? supabase.from("translations").select("entity_id, text, status").eq("entity_table", "vocab_entries").eq("field", "meaning").eq("locale", "uz").in("entity_id", entryIds)
      : Promise.resolve({ data: [] }),
    exampleIds.length
      ? supabase.from("translations").select("entity_id, text, status").eq("entity_table", "vocab_examples").eq("locale", "uz").in("entity_id", exampleIds)
      : Promise.resolve({ data: [] }),
    getPronunciationAudio(supabase, entryIds),
  ]);
  type Tr = { entity_id: string; text: string; status: ContentStatus };
  const mMap = new Map(((meanings.data ?? []) as Tr[]).map((t) => [t.entity_id, t]));
  const eMap = new Map(((exTr.data ?? []) as Tr[]).map((t) => [t.entity_id, t]));

  return {
    total,
    items: rows.map((r) => {
      const src = one(r.source);
      const m = mMap.get(r.id);
      return {
        id: r.id,
        key: r.key,
        term: r.term,
        pos: r.pos,
        level: r.level,
        status: r.status,
        topic: one(r.topic),
        attribution: src?.attribution_required ? src.attribution_text : null,
        meaning: m ? { text: m.text, status: m.status } : null,
        examples: [...(r.examples ?? [])]
          .sort((a, b) => a.sort - b.sort)
          .map((e) => ({ id: e.id, ko: e.sentence_ko, uz: eMap.get(e.id)?.text ?? null, status: e.status })),
        audio: audio.get(r.id) ?? null,
      };
    }),
  };
}

export type GrammarItem = {
  id: string;
  key: string;
  pattern: string;
  formula: string;
  level: number | null;
  status: ContentStatus;
  explanation: string | null;
  examples: { ko: string; uz: string | null }[];
};

export async function getGrammar(supabase: SupabaseClient): Promise<GrammarItem[]> {
  const { data } = await supabase
    .from("grammar_points")
    .select("id, key, pattern, formula, level, status, examples:grammar_examples(id, sentence_ko, sort)")
    .order("level")
    .order("key");
  type Row = { id: string; key: string; pattern: string; formula: string; level: number | null; status: ContentStatus; examples: { id: string; sentence_ko: string; sort: number }[] | null };
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const exIds = rows.flatMap((r) => (r.examples ?? []).map((e) => e.id));
  const [expl, exTr] = await Promise.all([
    supabase.from("translations").select("entity_id, text").eq("entity_table", "grammar_points").eq("field", "explanation").in("entity_id", ids),
    exIds.length ? supabase.from("translations").select("entity_id, text").eq("entity_table", "grammar_examples").in("entity_id", exIds) : Promise.resolve({ data: [] }),
  ]);
  const eMap = new Map(((expl.data ?? []) as { entity_id: string; text: string }[]).map((t) => [t.entity_id, t.text]));
  const xMap = new Map(((exTr.data ?? []) as { entity_id: string; text: string }[]).map((t) => [t.entity_id, t.text]));
  return rows.map((r) => ({
    id: r.id, key: r.key, pattern: r.pattern, formula: r.formula, level: r.level, status: r.status,
    explanation: eMap.get(r.id) ?? null,
    examples: [...(r.examples ?? [])].sort((a, b) => a.sort - b.sort).map((e) => ({ ko: e.sentence_ko, uz: xMap.get(e.id) ?? null })),
  }));
}

export type PracticeQuestion = {
  id: string;
  key: string;
  number_slot: number | null;
  stem_ko: string;
  prompt_ko: string | null;
  points: number;
  status: ContentStatus;
  passage: { id: string; body_ko: string; kind: string; speakers: { role: string; gender: "female" | "male" | null }[] } | null;
  audio: { storage_path: string; attribution: string | null } | null;
  options: { id: string; label: number; text_ko: string }[];
};

/** Mashq uchun savollar (to‘g‘ri javoblarsiz — javob faqat serverda tekshiriladi). */
export async function getPracticeQuestions(
  supabase: SupabaseClient,
  section: "listening" | "reading",
  limit = 10,
): Promise<PracticeQuestion[]> {
  const { data } = await supabase
    .from("questions")
    .select("id, key, number_slot, stem_ko, prompt_ko, points, status, passage:passages(id, body_ko, kind, speakers), options:question_options(id, label, text_ko)")
    .eq("section", section)
    .order("number_slot", { nullsFirst: false })
    .order("key")
    .limit(limit * 3);
  type Row = Omit<PracticeQuestion, "passage" | "audio"> & { passage: One<NonNullable<PracticeQuestion["passage"]>> };
  let rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, passage: one(r.passage), audio: null as PracticeQuestion["audio"] }));
  // Faqat 4 variantli savollar (nashr qilinganlarda bu DB tomonidan kafolatlangan)
  rows = rows.filter((r) => (r.options ?? []).length === 4);

  if (section === "listening") {
    const passageIds = rows.map((r) => r.passage?.id).filter(Boolean) as string[];
    if (passageIds.length === 0) return [];
    const { data: audio } = await supabase
      .from("publishable_audio_assets")
      .select("storage_path, attribution_text, transcript_passage_id")
      .in("transcript_passage_id", passageIds);
    const aMap = new Map(((audio ?? []) as { storage_path: string; attribution_text: string | null; transcript_passage_id: string }[]).map((a) => [a.transcript_passage_id, a]));
    // Huquqi va sifati tasdiqlangan native yozuv bo‘lsa — o‘sha; bo‘lmasa savol baribir
    // ko‘rsatiladi va ssenariy qurilmaning sintez ovozida o‘qiladi ("Sintez" belgisi bilan).
    rows = rows
      .filter((r) => r.passage)
      .map((r) => {
        const a = aMap.get(r.passage!.id);
        return { ...r, audio: a ? { storage_path: a.storage_path, attribution: a.attribution_text } : null };
      });
  }
  return rows.slice(0, limit).map((r) => ({ ...r, options: [...r.options].sort((a, b) => a.label - b.label) }));
}

export type WritingMaterial = {
  title?: string;
  note?: string;
  survey?: string;
  columns?: string[];
  rows?: string[][];
  extra?: string[];
};

export type WritingTaskItem = {
  id: string;
  key: string;
  task_no: number;
  prompt_ko: string;
  min_chars: number | null;
  max_chars: number | null;
  points: number;
  status: ContentStatus;
  material: WritingMaterial;
  instruction_uz: string | null;
  model_answer: string | null;
  model_commentary_uz: string | null;
};

export async function getWritingTasks(supabase: SupabaseClient): Promise<WritingTaskItem[]> {
  const { data } = await supabase
    .from("writing_tasks")
    .select("id, key, task_no, prompt_ko, material, min_chars, max_chars, points, status, model_answers(id, body_ko)")
    .order("task_no")
    .order("key");
  type Row = Omit<WritingTaskItem, "model_answer" | "instruction_uz" | "model_commentary_uz" | "material"> & {
    material: WritingMaterial | null;
    model_answers: { id: string; body_ko: string }[] | null;
  };
  const rows = (data ?? []) as Row[];
  const taskIds = rows.map((r) => r.id);
  const answerIds = rows.flatMap((r) => (r.model_answers ?? []).map((m) => m.id));
  // Tarjimalar RLS orqali faqat nashr qilingan holatda qaytadi
  const [instr, comm] = await Promise.all([
    taskIds.length
      ? supabase.from("translations").select("entity_id, text").eq("entity_table", "writing_tasks").eq("field", "instruction").eq("locale", "uz").in("entity_id", taskIds)
      : Promise.resolve({ data: [] }),
    answerIds.length
      ? supabase.from("translations").select("entity_id, text").eq("entity_table", "model_answers").eq("field", "commentary").eq("locale", "uz").in("entity_id", answerIds)
      : Promise.resolve({ data: [] }),
  ]);
  const toMap = (d: unknown) => new Map(((d ?? []) as { entity_id: string; text: string }[]).map((t) => [t.entity_id, t.text]));
  const instrMap = toMap(instr.data);
  const commMap = toMap(comm.data);
  return rows.map(({ model_answers, material, ...r }) => {
    const answer = model_answers?.[0] ?? null;
    return {
      ...r,
      material: material ?? {},
      instruction_uz: instrMap.get(r.id) ?? null,
      model_answer: answer?.body_ko ?? null,
      model_commentary_uz: answer ? (commMap.get(answer.id) ?? null) : null,
    };
  });
}

export async function getMockTests(supabase: SupabaseClient) {
  const { data } = await supabase.from("mock_tests").select("id, key, title, status, items:mock_test_items(position)").order("key");
  return ((data ?? []) as { id: string; key: string; title: string; status: ContentStatus; items: { position: number }[] | null }[]).map((m) => ({
    ...m,
    itemCount: m.items?.length ?? 0,
  }));
}
