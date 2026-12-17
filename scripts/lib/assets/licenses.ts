/**
 * Licence policy for assets used in videos that may be monetised (Instagram Reels for a brand).
 * Verdicts are conservative: anything unknown needs a human licence check before use.
 */
export type LicenseVerdict = {
  /** may appear in a commercial/monetised video */
  commercial: boolean;
  /** may be modified (recoloured, cut, exploded, re-lit) */
  modify: boolean;
  /** a credit line is required (put it in post.md and the asset manifest) */
  attribution: boolean;
  /** derivative works must carry the same licence (fine for a video; flag it) */
  shareAlike: boolean;
  /** a person must read the licence before use */
  review: boolean;
  note: string;
};

const V = (commercial: boolean, modify: boolean, attribution: boolean, note: string, extra: Partial<LicenseVerdict> = {}): LicenseVerdict => ({
  commercial,
  modify,
  attribution,
  shareAlike: false,
  review: false,
  note,
  ...extra,
});

const TABLE: Record<string, LicenseVerdict> = {
  "cc0-1.0": V(true, true, false, "public domain dedication; no conditions"),
  original: V(true, true, false, "made in this project"),
  "cc-by-4.0": V(true, true, true, "credit the author"),
  "cc-by-3.0": V(true, true, true, "credit the author"),
  "cc-by-sa-4.0": V(true, true, true, "credit the author; adaptations of the asset itself must stay CC BY-SA", { shareAlike: true }),
  mit: V(true, true, true, "keep the copyright notice with redistributed code/files"),
  "apache-2.0": V(true, true, true, "keep the licence/NOTICE with redistributed files"),
  isc: V(true, true, true, "keep the copyright notice"),
  "ofl-1.1": V(true, true, true, "fonts/icons under SIL OFL; do not sell the font itself"),
  "cc-by-nc-4.0": V(false, true, true, "non-commercial only — not for monetised reels"),
  "cc-by-nc-sa-4.0": V(false, true, true, "non-commercial only — not for monetised reels", { shareAlike: true }),
  "cc-by-nd-4.0": V(true, false, true, "no derivatives — cannot be exploded, cut or recoloured"),
  "cc-by-nc-nd-4.0": V(false, false, true, "non-commercial, no derivatives"),
  "sketchfab-standard": V(true, true, false, "Sketchfab Store 'Standard' licence: paid per model; read the store terms", { review: true }),
  "sketchfab-editorial": V(false, true, false, "editorial use only — not for promotional reels", { review: true }),
  generated: V(true, true, false, "generated with a paid provider; check that provider's output terms", { review: true }),
};

export function normaliseLicenseId(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/^cc[\s_-]?0$/, "cc0-1.0")
    .replace(/\s+/g, "-")
    .replace(/^(cc-by[a-z-]*)$/, "$1-4.0");
}

export function licenseVerdict(id: string): LicenseVerdict {
  return TABLE[normaliseLicenseId(id)] ?? V(false, false, true, `unknown licence "${id}" — read it before use`, { review: true });
}

/** Can this licence be used for the need? (commercial video, and modification when the animation changes the model) */
export function licenseAllows(id: string, need: { commercial?: boolean; modify?: boolean }): { ok: boolean; reason: string } {
  const v = licenseVerdict(id);
  if (need.commercial !== false && !v.commercial) return { ok: false, reason: v.note };
  if (need.modify && !v.modify) return { ok: false, reason: v.note };
  return { ok: true, reason: v.review ? `needs licence review: ${v.note}` : v.note };
}
