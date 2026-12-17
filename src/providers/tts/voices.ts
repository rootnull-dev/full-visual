/**
 * Voice catalogue for the workspace voice picker.
 *
 * Kokoro voices: the 54 voice packs in hexgrad/Kokoro-82M (listed from the repo 2026-12-11) with the overall grade
 * published in its VOICES.md (null where VOICES.md gives none). Kokoro's first letter = language/accent,
 * second = f/m. Display names are the Kokoro voice names; tags are added at runtime from measured samples.
 *
 * Paid voices are listed so they can be chosen, never sampled (a sample would be a paid request).
 */
export type VoiceLang = "en" | "es" | "fr" | "hi" | "it" | "pt" | "ja" | "zh";
export type VoiceEntry = {
  provider: string;
  id: string;
  name: string;
  lang: VoiceLang;
  accent: string | null;
  gender: "female" | "male" | null;
  /** Kokoro VOICES.md overall grade */
  grade: string | null;
  paid: boolean;
  note?: string;
};

export const LANG_LABEL: Record<VoiceLang, { label: string; glyph: string }> = {
  en: { label: "English", glyph: "Aa" },
  es: { label: "Español", glyph: "Ññ" },
  fr: { label: "Français", glyph: "Éé" },
  hi: { label: "हिन्दी", glyph: "अ" },
  it: { label: "Italiano", glyph: "Ìì" },
  pt: { label: "Português", glyph: "Çç" },
  ja: { label: "日本語", glyph: "あ" },
  zh: { label: "中文", glyph: "中" },
};

/** Kokoro pipeline lang_code per voice prefix letter */
export const KOKORO_LANG_CODE: Record<string, string> = { a: "a", b: "b", e: "e", f: "f", h: "h", i: "i", j: "j", p: "p", z: "z" };
const PREFIX: Record<string, { lang: VoiceLang; accent: string | null }> = {
  a: { lang: "en", accent: "American" },
  b: { lang: "en", accent: "British" },
  e: { lang: "es", accent: null },
  f: { lang: "fr", accent: null },
  h: { lang: "hi", accent: null },
  i: { lang: "it", accent: null },
  j: { lang: "ja", accent: null },
  p: { lang: "pt", accent: "Brazilian" },
  z: { lang: "zh", accent: "Mandarin" },
};

const KOKORO_GRADES: Record<string, string | null> = {
  af_heart: "A", af_alloy: "C", af_aoede: "C+", af_bella: "A-", af_jessica: "D", af_kore: "C+", af_nicole: "B-", af_nova: "C", af_river: "D", af_sarah: "C+", af_sky: "C-",
  am_adam: "F+", am_echo: "D", am_eric: "D", am_fenrir: "C+", am_liam: "D", am_michael: "C+", am_onyx: "D", am_puck: "C+", am_santa: "D-",
  bf_alice: "D", bf_emma: "B-", bf_isabella: "C", bf_lily: "D", bm_daniel: "D", bm_fable: "C", bm_george: "C", bm_lewis: "D+",
  ef_dora: null, em_alex: null, em_santa: null, ff_siwis: "B-", hf_alpha: "C", hf_beta: "C", hm_omega: "C", hm_psi: "C", if_sara: "C", im_nicola: "C",
  jf_alpha: "C+", jf_gongitsune: "C", jf_nezumi: "C-", jf_tebukuro: "C", jm_kumo: "C-", pf_dora: null, pm_alex: null, pm_santa: null,
  zf_xiaobei: "D", zf_xiaoni: "D", zf_xiaoxiao: "D", zf_xiaoyi: "D", zm_yunjian: "D", zm_yunxi: "D", zm_yunxia: "D", zm_yunyang: "D",
};

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function kokoroVoiceInfo(id: string): { lang: VoiceLang; accent: string | null; langCode: string } | null {
  const p = PREFIX[id[0]];
  return p ? { ...p, langCode: KOKORO_LANG_CODE[id[0]] } : null;
}

export const KOKORO_VOICES: VoiceEntry[] = Object.entries(KOKORO_GRADES).map(([id, grade]) => {
  const p = PREFIX[id[0]];
  return { provider: "kokoro", id, name: title(id.slice(3)), lang: p.lang, accent: p.accent, gender: id[1] === "f" ? "female" : "male", grade, paid: false };
});

/** OpenAI gpt-4o-mini-tts built-in voices (platform.openai.com docs, text-to-speech guide). */
const OPENAI_VOICES = ["alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse"];
export const PAID_VOICES: VoiceEntry[] = [
  ...OPENAI_VOICES.map((v) => ({ provider: "openai", id: v, name: title(v), lang: "en" as VoiceLang, accent: null, gender: null, grade: null, paid: true })),
  { provider: "elevenlabs", id: "", name: "ElevenLabs voice", lang: "en", accent: null, gender: null, grade: null, paid: true, note: "voice id from your ElevenLabs library (or ELEVENLABS_VOICE_ID in .env)" },
  { provider: "fish-audio", id: "", name: "Fish Audio voice", lang: "en", accent: null, gender: null, grade: null, paid: true, note: "reference id of a Fish Audio voice (or FISH_AUDIO_VOICE_ID in .env)" },
];

/** Short original sample line per language (used for local previews only). */
export const SAMPLE_TEXT: Record<VoiceLang, string> = {
  en: "Here's how your keyboard knows exactly which key you pressed.",
  es: "Así es como tu teclado sabe exactamente qué tecla pulsaste.",
  fr: "Voici comment ton clavier sait exactement quelle touche tu as pressée.",
  hi: "आपका कीबोर्ड कैसे जानता है कि आपने कौन सी कुंजी दबाई।",
  it: "Ecco come la tua tastiera sa esattamente quale tasto hai premuto.",
  pt: "Veja como o seu teclado sabe exatamente qual tecla você apertou.",
  ja: "キーボードはどのキーを押したかをこうして知っています。",
  zh: "这就是键盘知道你按了哪个键的方法。",
};
