/**
 * Which language the study assistant replies in: the one the learner types.
 * The menu language only decides before anything has been typed.
 */

export type ChatLang = "th" | "en";

const THAI = /[฀-๿]/;

/** "answer in English", "ขอเป็นภาษาไทย": an asked-for language beats the typed one. */
function askedFor(text: string): ChatLang | null {
  if (/\b(in|into) english\b|(เป็น|ใช้|ด้วย)\s*(ภาษา)?\s*(อังกฤษ|english)/i.test(text)) return "en";
  if (/\b(in|into) thai\b|(เป็น|ใช้|ด้วย)\s*(ภาษา)?\s*ไทย/i.test(text)) return "th";
  return null;
}

/**
 * The language of one message. A few English words alone ("merge conflict?",
 * "ok") say nothing, because Thai speakers type those too, so the conversation
 * stays in the language it was in.
 */
export function chatLangOf(text: string, current: ChatLang): ChatLang {
  const asked = askedFor(text);
  if (asked) return asked;
  if (THAI.test(text)) return "th";
  const words = text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  return words.length >= 4 ||
    /^(what|how|why|when|where|who|which|explain|summari[sz]e|tell|show|give|can|could|is|are|do|does|should)\b/i.test(text.trim())
    ? "en"
    : current;
}

/** Is this text written in the language it should be? Technical terms stay in English either way. */
export function writtenIn(text: string, lang: ChatLang): boolean {
  const thai = (text.match(/[฀-๿]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (thai + latin < 12) return true;
  const share = thai / (thai + latin);
  return lang === "th" ? share > 0.25 : share < 0.35;
}
