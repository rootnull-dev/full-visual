import { z } from "zod";

/** One narrated word with measured timing (seconds, relative to narration start). */
export const WordSchema = z.object({
  id: z.number().int().nonnegative(),
  /** Display text including leading/trailing punctuation, e.g. `world,` */
  text: z.string().min(1),
  /** Bare word without punctuation, e.g. `world` */
  word: z.string().min(1),
  punct: z.string().default(""),
  sentence: z.number().int().nonnegative(),
  paragraph: z.number().int().nonnegative().default(0),
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  confidence: z.number().min(0).max(1).default(1),
  source: z.string().nullable().optional(),
  interpolated: z.boolean().optional(),
  whisperDrift: z.number().optional(),
  /** Optional manual emphasis marker (caption keyword / animation accent). */
  emphasis: z.boolean().optional(),
});
export type Word = z.infer<typeof WordSchema>;

export const WordsFileSchema = z.object({
  version: z.literal(1),
  source: z.object({
    script: z.string().nullable().optional(),
    audio: z.string().nullable().optional(),
    audioSha256: z.string().nullable().optional(),
    timing: z.enum(["tts+whisper", "whisper", "tts", "provider", "fixture"]),
    whisperModel: z.string().nullable().optional(),
  }),
  duration: z.number().nullable().optional(),
  stats: z
    .object({ words: z.number(), interpolated: z.number(), meanWhisperDrift: z.number().optional() })
    .optional(),
  words: z.array(WordSchema),
});
export type WordsFile = z.infer<typeof WordsFileSchema>;

export type WordIssue = { level: "error" | "warning"; message: string; wordId?: number };

/** Validate ordering, overlaps, ids and interpolation ratio. Pure; unit-tested. */
export function validateWords(file: WordsFile, opts: { audioDuration?: number; maxInterpolatedRatio?: number } = {}): WordIssue[] {
  const issues: WordIssue[] = [];
  const ids = new Set<number>();
  const words = file.words;
  if (words.length === 0) issues.push({ level: "error", message: "words.json has no words" });
  words.forEach((w, i) => {
    if (ids.has(w.id)) issues.push({ level: "error", message: `duplicate word id ${w.id}`, wordId: w.id });
    ids.add(w.id);
    if (w.end <= w.start) issues.push({ level: "error", message: `word ${w.id} "${w.text}" has end <= start`, wordId: w.id });
    if (i > 0 && w.start < words[i - 1].start) issues.push({ level: "error", message: `word ${w.id} starts before previous word`, wordId: w.id });
    if (i > 0 && w.start < words[i - 1].end - 0.001) issues.push({ level: "warning", message: `word ${w.id} overlaps previous word`, wordId: w.id });
    if (w.confidence < 0.5 && !w.interpolated) issues.push({ level: "warning", message: `low confidence ${w.confidence} for "${w.text}"`, wordId: w.id });
  });
  const interp = words.filter((w) => w.interpolated).length;
  const ratio = words.length ? interp / words.length : 0;
  if (ratio > (opts.maxInterpolatedRatio ?? 0.05)) {
    issues.push({ level: "error", message: `${interp}/${words.length} words have interpolated (unmeasured) timing` });
  } else if (interp > 0) {
    issues.push({ level: "warning", message: `${interp} word(s) have interpolated timing` });
  }
  if (opts.audioDuration !== undefined && words.length) {
    const last = words[words.length - 1];
    if (last.end > opts.audioDuration + 0.05) {
      issues.push({ level: "error", message: `last word ends at ${last.end}s but audio is ${opts.audioDuration}s` });
    }
  }
  return issues;
}
