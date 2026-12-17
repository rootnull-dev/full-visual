import type { LicenseInfo } from "../../../src/schemas/audio";

/**
 * Licence policy for sounds we trim, fade, level and mix into published (possibly monetised) video.
 * Allowed: cc0, pdm (public domain mark), by (attribution, credit kept). Blocked: anything NC (no commercial use),
 * ND (no adaptations — we always edit), SA (share-alike would bind the whole video), sampling+ / nc-sampling+, unknown.
 * Sources: Creative Commons licence deeds; Openverse `license_type=commercial` returns only cc0/by for audio (checked
 * live 2026-12-11); earshot real-sound and real-sfx block the same set.
 */
export const ALLOWED_LICENSES = ["original", "cc0", "pdm", "by"] as const;

const NAMES: Record<string, string> = {
  original: "Original (made in this project)",
  cc0: "CC0 1.0 (public domain dedication)",
  pdm: "Public Domain Mark",
  by: "CC BY",
  "by-sa": "CC BY-SA",
  "by-nd": "CC BY-ND",
  "by-nc": "CC BY-NC",
  "by-nc-sa": "CC BY-NC-SA",
  "by-nc-nd": "CC BY-NC-ND",
  "sampling+": "CC Sampling+",
  "nc-sampling+": "CC NC-Sampling+",
};

export function licenseName(code: string, version?: string) {
  return `${NAMES[code] ?? code}${version && code !== "original" && code !== "pdm" && !NAMES[code]?.includes("1.0") ? ` ${version}` : ""}`;
}

/** Decide whether a licence code allows use in our videos, and why not. */
export function checkLicense(code: string): { ok: boolean; commercial: boolean; modification: boolean; attributionRequired: boolean; reason: string } {
  const c = code.toLowerCase();
  const nc = c.includes("nc");
  const nd = c.includes("nd");
  const sa = c.includes("sa");
  const sampling = c.includes("sampling");
  const known = c in NAMES;
  const commercial = known && !nc && !sampling;
  const modification = known && !nd;
  const attributionRequired = c.startsWith("by");
  const ok = (ALLOWED_LICENSES as readonly string[]).includes(c);
  const reason = ok
    ? attributionRequired
      ? "commercial use and edits allowed; credit required"
      : "commercial use and edits allowed; no credit required"
    : !known
      ? `unknown licence "${code}" — not verifiable`
      : nc
        ? "non-commercial only"
        : nd
          ? "no derivatives (we trim, fade and mix)"
          : sa
            ? "share-alike would bind the published video"
            : sampling
              ? "sampling licence excludes use of the whole work"
              : "not allowed";
  return { ok, commercial, modification, attributionRequired, reason };
}

/** Build a LicenseInfo for a fetched work, including the exact credit line. */
export function licenseInfo(o: { code: string; version?: string; url?: string; title?: string; creator?: string; landingUrl?: string; providerAttribution?: string }): LicenseInfo {
  const chk = checkLicense(o.code);
  const credit = `"${o.title ?? "Untitled"}" by ${o.creator ?? "unknown"}${o.landingUrl ? ` (${o.landingUrl})` : ""}, ${licenseName(o.code.toLowerCase(), o.version)}${o.url ? ` — ${o.url}` : ""}`;
  return {
    code: o.code.toLowerCase(),
    version: o.version,
    url: o.url,
    commercial: chk.commercial,
    modification: chk.modification,
    attributionRequired: chk.attributionRequired,
    // keep a credit line even for CC0 (courtesy + provenance), required only for BY
    attribution: o.providerAttribution ?? credit,
    verified: `licence code "${o.code}" checked against policy (${chk.reason})`,
  };
}
