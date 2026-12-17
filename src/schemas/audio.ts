import { z } from "zod";

/**
 * Sound design engine schemas: the permanent sound library (sound-library/index.json), licence records and the
 * brand/project audio preferences used by the planner (scripts/lib/audio/planner.ts) and mixer (mix.ts).
 */

export const SOUND_CATEGORIES = [
  "transition",
  "ui",
  "impact",
  "build",
  "typing",
  "mechanical",
  "movement",
  "foley",
  "data",
  "ambience",
  "music",
  "other",
] as const;
export type SoundCategory = (typeof SOUND_CATEGORIES)[number];

export const LicenseInfoSchema = z.object({
  /** SPDX-like short code: original | cc0 | pdm | by | by-sa | by-nc | by-nd | by-nc-sa | by-nc-nd | sampling+ | nc-sampling+ | unknown */
  code: z.string(),
  version: z.string().optional(),
  url: z.string().optional(),
  /** allowed in monetised/published video */
  commercial: z.boolean(),
  /** allowed to trim / fade / level / mix (we always do) */
  modification: z.boolean(),
  attributionRequired: z.boolean(),
  /** exact credit line to publish when attributionRequired */
  attribution: z.string().optional(),
  /** human note on how commercial use was verified */
  verified: z.string().optional(),
});
export type LicenseInfo = z.infer<typeof LicenseInfoSchema>;

export const SoundSourceSchema = z.object({
  kind: z.enum(["original", "openverse", "earshot", "import"]),
  /** e.g. freesound, wikimedia_audio, jamendo (Openverse provider) */
  provider: z.string().optional(),
  /** provider-side id (Openverse uuid) */
  id: z.string().optional(),
  /** direct file URL it was fetched from */
  url: z.string().optional(),
  /** human page for the work */
  landingUrl: z.string().optional(),
  title: z.string().optional(),
  creator: z.string().optional(),
  creatorUrl: z.string().optional(),
  /** how an original/generated sound was made */
  generator: z.string().optional(),
  fetchedAt: z.string().optional(),
});
export type SoundSource = z.infer<typeof SoundSourceSchema>;

export const SoundAnalysisSchema = z.object({
  durationSec: z.number(),
  sampleRate: z.number(),
  channels: z.number(),
  /** sample peak dBFS */
  peakDb: z.number(),
  rmsDb: z.number(),
  /** integrated loudness (null when too short for EBU R128 gating) */
  lufs: z.number().nullable(),
  /** first point the envelope rises above peak − 20 dB */
  onsetSec: z.number(),
  /** loudest 10 ms window — what should land on the visual event */
  peakTimeSec: z.number(),
  attackMs: z.number(),
  /** spectral centroid (brightness) */
  centroidHz: z.number(),
  /** samples at |x| ≥ 0.999 */
  clippedSamples: z.number(),
  crestDb: z.number(),
  silenceHeadSec: z.number(),
  silenceTailSec: z.number(),
});
export type SoundAnalysis = z.infer<typeof SoundAnalysisSchema>;

export const SoundUsageSchema = z.object({
  project: z.string(),
  /** seconds in the video */
  at: z.number(),
  role: z.string().optional(),
  date: z.string(),
  /** "approved" once the user signed off the mix that used it */
  state: z.enum(["planned", "approved"]).default("planned"),
});

export const SoundEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  title: z.string(),
  /** public/-relative file, e.g. sfx/whoosh.wav or sfx/lib/ov-1a2b3c4d.wav */
  file: z.string(),
  category: z.enum(SOUND_CATEGORIES),
  tags: z.array(z.string()).default([]),
  description: z.string().optional(),
  loopable: z.boolean().default(false),
  /** physical recording (true) vs synthetic/procedural — the planner prefers recordings for physical events */
  recorded: z.boolean().default(false),
  source: SoundSourceSchema,
  license: LicenseInfoSchema,
  /** approved = usable by the planner; candidate = fetched, awaiting review; rejected = never use */
  status: z.enum(["approved", "candidate", "rejected"]).default("candidate"),
  analysis: SoundAnalysisSchema.optional(),
  usage: z.array(SoundUsageSchema).default([]),
  sha256: z.string().optional(),
  addedAt: z.string(),
  note: z.string().optional(),
});
export type SoundEntry = z.infer<typeof SoundEntrySchema>;

export const SoundLibrarySchema = z.object({
  version: z.literal(1),
  sounds: z.array(SoundEntrySchema),
});
export type SoundLibrary = z.infer<typeof SoundLibrarySchema>;

/** Brand / project audio preferences. Every field optional; DEFAULT_AUDIO_PREFS fills the rest. */
export const AudioPrefsSchema = z.object({
  /** how much sound design: off = narration only; minimal ≈ 6/min; balanced ≈ 12/min; rich ≈ 18/min */
  intensity: z.enum(["off", "minimal", "balanced", "rich"]).optional(),
  /** transition sound family */
  transitions: z.enum(["whoosh", "swish", "soft", "none"]).optional(),
  music: z
    .object({
      enabled: z.boolean().optional(),
      /** library tag/style to pick a bed by, e.g. "ambient", "electronic", "cinematic" */
      style: z.string().optional(),
      /** explicit public/-relative file */
      src: z.string().optional(),
      /** bed loudness in LU relative to the narration's integrated loudness (−20 = 20 LU under the voice) */
      gainDb: z.number().min(-60).max(0).optional(),
      /** extra attenuation while words are spoken */
      duckDb: z.number().min(-40).max(0).optional(),
    })
    .optional(),
  /** room-tone bed; gainDb = loudness in LU relative to the narration */
  ambience: z.object({ enabled: z.boolean().optional(), gainDb: z.number().min(-60).max(0).optional() }).optional(),
  /** target sample peak per family in dB relative to the narration's integrated loudness (under speech; +2 dB in gaps) */
  levels: z
    .object({
      transition: z.number(),
      ui: z.number(),
      impact: z.number(),
      mechanical: z.number(),
      data: z.number(),
      typing: z.number(),
      build: z.number(),
    })
    .partial()
    .optional(),
  narration: z.object({ clarity: z.boolean().optional(), gainDb: z.number().optional() }).optional(),
  loudnessLufs: z.number().optional(),
  truePeakDb: z.number().optional(),
  /** retrieval sources the planner may use (local is always allowed) */
  sources: z.object({ openverse: z.boolean().optional(), earshot: z.boolean().optional() }).optional(),
});
export type AudioPrefsInput = z.infer<typeof AudioPrefsSchema>;

export type AudioPrefs = {
  intensity: "off" | "minimal" | "balanced" | "rich";
  transitions: "whoosh" | "swish" | "soft" | "none";
  music: { enabled: boolean; style: string; src?: string; gainDb: number; duckDb: number };
  ambience: { enabled: boolean; gainDb: number };
  levels: { transition: number; ui: number; impact: number; mechanical: number; data: number; typing: number; build: number };
  narration: { clarity: boolean; gainDb: number };
  loudnessLufs: number;
  truePeakDb: number;
  sources: { openverse: boolean; earshot: boolean };
};

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  intensity: "balanced",
  transitions: "whoosh",
  music: { enabled: false, style: "ambient", gainDb: -20, duckDb: -8 },
  ambience: { enabled: true, gainDb: -40 },
  // calibrated between real-sfx role peaks (−6…−10 dB under voice) and this studio's approved hand mix (earbuds-anc)
  levels: { transition: 1, ui: -1, impact: 4, mechanical: 1, data: -5, typing: -3, build: -3 },
  narration: { clarity: true, gainDb: 0 },
  loudnessLufs: -14,
  truePeakDb: -1,
  sources: { openverse: true, earshot: false },
};

/** brand prefs, then project prefs, over the defaults (later wins). */
export function mergeAudioPrefs(...layers: Array<AudioPrefsInput | undefined | null>): AudioPrefs {
  const out: AudioPrefs = structuredClone(DEFAULT_AUDIO_PREFS);
  for (const l of layers) {
    if (!l) continue;
    if (l.intensity) out.intensity = l.intensity;
    if (l.transitions) out.transitions = l.transitions;
    if (l.loudnessLufs !== undefined) out.loudnessLufs = l.loudnessLufs;
    if (l.truePeakDb !== undefined) out.truePeakDb = l.truePeakDb;
    if (l.music) Object.assign(out.music, strip(l.music));
    if (l.ambience) Object.assign(out.ambience, strip(l.ambience));
    if (l.levels) Object.assign(out.levels, strip(l.levels));
    if (l.narration) Object.assign(out.narration, strip(l.narration));
    if (l.sources) Object.assign(out.sources, strip(l.sources));
  }
  return out;
}
const strip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
