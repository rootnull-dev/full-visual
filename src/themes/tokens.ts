import { FONT_MONO, FONT_SANS } from "./fonts";

/**
 * House design tokens for the default "reference-cinematic-technical" style.
 * Roles derived from references/color-palette.json; values are original choices.
 */
export type Theme = {
  id: string;
  fonts: { sans: string; mono: string };
  color: {
    bg: string;
    bgRaised: string;
    stageIndigo: [string, string];
    stageGreen: [string, string];
    stageWarm: [string, string];
    stageNeutral: [string, string];
    ink: string;
    inkMuted: string;
    inkFaint: string;
    line: string;
    lineStrong: string;
    accent: string;
    accentSoft: string;
    accentDeep: string;
    contrast: string;
    warn: string;
    danger: string;
    info: string;
    paper: string;
    paperInk: string;
    card: string;
    cardBorder: string;
  };
  radius: { sm: number; md: number; lg: number };
  /** design-space safe zone for 1080x1920 */
  safe: { x0: number; x1: number; y0: number; y1: number };
};

export const REFERENCE_THEME: Theme = {
  id: "reference-cinematic-technical",
  fonts: { sans: FONT_SANS, mono: FONT_MONO },
  color: {
    bg: "#08080C",
    bgRaised: "#121318",
    stageIndigo: ["#14122E", "#07060F"],
    stageGreen: ["#0C1A14", "#030605"],
    stageWarm: ["#2E241C", "#0B0807"],
    stageNeutral: ["#17181E", "#07070A"],
    ink: "#F4F5F7",
    inkMuted: "#9A9BA3",
    inkFaint: "#5C5D66",
    line: "rgba(255,255,255,0.08)",
    lineStrong: "rgba(255,255,255,0.18)",
    accent: "#56C98B",
    accentSoft: "rgba(86,201,139,0.18)",
    accentDeep: "#2F8A5C",
    contrast: "#E8779F",
    warn: "#F2B24C",
    danger: "#F0605D",
    info: "#5B8DEF",
    paper: "#F7F6F0",
    paperInk: "#17171B",
    card: "rgba(22,23,28,0.92)",
    cardBorder: "rgba(255,255,255,0.12)",
  },
  radius: { sm: 8, md: 14, lg: 22 },
  safe: { x0: 80, x1: 1000, y0: 180, y1: 1700 },
};

export const THEMES: Record<string, Theme> = { [REFERENCE_THEME.id]: REFERENCE_THEME };
