import { z } from "zod";
import { AudioPrefsSchema } from "./audio";

export const BRAND_BACKGROUNDS = ["stage", "plain", "grid", "dots", "mat"] as const;
export const BRAND_LINES = ["light", "medium", "bold"] as const;
export const KEYWORD_STYLES = ["box", "marker", "underline", "color", "italic"] as const;
/** drawing styles (src/components/backgrounds/brandStyles.ts): how every scene is drawn, not just its colours */
export const BRAND_STYLES = ["studio", "hairline", "blueprint", "neon", "chalk", "print"] as const;
export type BrandStyleId = (typeof BRAND_STYLES)[number];
export type BrandBackground = (typeof BRAND_BACKGROUNDS)[number];
export type BrandLines = (typeof BRAND_LINES)[number];
export type KeywordStyle = (typeof KEYWORD_STYLES)[number];

const hex = z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "use #RRGGBB or #RRGGBBAA");

/**
 * Brand profile: per-channel/per-client overrides applied on top of a style theme.
 * Stored in brands/<id>.json and referenced by storyboard.json `brand`.
 * Every field is optional; "default" is the empty profile.
 */
export const BrandSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** theme colour overrides (keys of Theme.color) */
  colors: z
    .object({ accent: hex, accentDeep: hex, contrast: hex, warn: hex, danger: hex, info: hex, bg: hex, ink: hex, inkMuted: hex })
    .partial()
    .default({}),
  captions: z
    .object({
      /** caption preset id (overrides storyboard captions.preset when set) */
      preset: z.string().optional(),
      colors: z
        .object({ active: z.string(), context: z.string(), keywordText: z.string(), selectionFill: z.string(), selectionStroke: z.string(), handleFill: z.string(), handleRing: z.string() })
        .partial()
        .default({}),
      /** caption colours on light (paper) scenes, e.g. scenes with captions.tone "light"; win over `colors` there */
      lightColors: z
        .object({ active: z.string(), context: z.string(), keywordText: z.string(), selectionFill: z.string(), selectionStroke: z.string(), handleFill: z.string(), handleRing: z.string() })
        .partial()
        .optional(),
    })
    .default({ colors: {} }),
  /** small persistent handle/watermark, e.g. "@yourchannel" */
  handle: z
    .object({
      text: z.string().min(1),
      /** "bottom-center" = quiet watermark centred under the content (y ≈ 87 % of the frame, reference ig-dgiucn-mfpg) */
      position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "bottom-center"]).default("top-left"),
      opacity: z.number().min(0).max(1).default(0.55),
      /** text colour; mid-grey reads on dark and light paper alike */
      color: z.string().optional(),
      /** font size in px (1080-wide frame) */
      size: z.number().positive().optional(),
    })
    .optional(),
  /** default voice for `fv voice` when no --provider/--voice flags are passed */
  voice: z.object({ provider: z.string().default("kokoro"), voice: z.string().optional(), speed: z.number().positive().optional() }).optional(),
  presenter: z.object({ enabled: z.boolean().optional(), character: z.string().optional() }).optional(),
  /**
   * Visual look applied to every scene backdrop and caption: paper/ink come from `colors.bg` / `colors.ink`.
   * background "stage" keeps each scene's own cinematic tint; the others paint the brand paper + pattern instead.
   */
  look: z
    .object({
      /** name of the workspace preset last applied (informational) */
      preset: z.string().optional(),
      /** drawing style: scene treatment (outline/glow/chalk/duotone), ornaments and caption tweaks; unset = studio */
      style: z.enum(BRAND_STYLES).optional(),
      background: z.enum(BRAND_BACKGROUNDS).default("stage"),
      lines: z.enum(BRAND_LINES).default("light"),
      /** keyword highlight style; unset = the caption preset's own (box with handles) */
      keyword: z.enum(KEYWORD_STYLES).optional(),
    })
    .optional(),
  /** sound design preferences (intensity, music style, transition sounds, levels); unset = DEFAULT_AUDIO_PREFS */
  audio: AudioPrefsSchema.optional(),
});
export type Brand = z.infer<typeof BrandSchema>;

export const DEFAULT_BRAND: Brand = { version: 1, id: "default", name: "Default", colors: {}, captions: { colors: {} } };
