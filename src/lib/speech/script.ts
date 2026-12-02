/**
 * Tinglash ssenariysini rollar bo‘yicha bo‘laklarga ajratish (sintez ovoz uchun).
 * "남자: …" / "여자: …" qatorlari; prefikssiz matn — bitta so‘zlovchi (e’lon, ma’ruza).
 * Bo‘sh replika ("남자: " — davomini tanlash kerak bo‘lgan joy) o‘qilmaydi.
 */
export type Gender = "female" | "male" | null;
export type ScriptSegment = { role: string | null; gender: Gender; text: string };

const ROLE_RE = /^\s*([가-힣A-Za-z]{1,6})\s*[:：]\s*(.*)$/;

function guessGender(role: string | null): Gender {
  if (!role) return null;
  if (/남자|남성|남/.test(role)) return "male";
  if (/여자|여성|여/.test(role)) return "female";
  return null;
}

export function parseScript(body: string, speakers: { role: string; gender: Gender }[] = []): ScriptSegment[] {
  const byRole = new Map(speakers.map((s) => [s.role, s.gender]));
  const out: ScriptSegment[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = ROLE_RE.exec(line);
    if (m) {
      const role = m[1];
      const text = m[2].trim();
      if (!text) continue;
      const gender = byRole.has(role) ? (byRole.get(role) ?? null) : guessGender(role);
      out.push({ role, gender, text });
    } else {
      const prev = out[out.length - 1];
      // Davom etgan qator: oldingi so‘zlovchiga qo‘shiladi
      if (prev) prev.text = `${prev.text} ${line}`;
      else out.push({ role: null, gender: speakers.length === 1 ? speakers[0].gender : null, text: line });
    }
  }
  return out;
}

/** Ovoz balandligi: ikki kishilik dialogda erkak va ayolni ajratish uchun. */
export function pitchFor(gender: Gender): number {
  return gender === "male" ? 0.8 : gender === "female" ? 1.15 : 1;
}
