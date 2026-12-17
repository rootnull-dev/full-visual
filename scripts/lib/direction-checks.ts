import type { ResolvedProject } from "../../src/storyboard/timeline";
import { segmentPhrases } from "../../src/components/captions/segment";
import { projectCaptionPreset } from "../../src/components/captions/presets";

/**
 * Direction checks learned from the reference library (references/library/DESIGN-RULES.md §2–3). Warnings, not errors:
 *  - scene changes should land in a sentence gap, not inside a spoken word (rule 2)
 *  - at most one boxed keyword per caption page (caption preset)
 */
export function directionWarnings(r: ResolvedProject): string[] {
  const out: string[] = [];
  const fps = r.fps;
  if (r.words.length) {
    for (const s of r.scenes.slice(1)) {
      const t = s.startFrame / fps;
      const w = r.words.find((x) => t > x.start + 0.04 && t < x.end - 0.04);
      if (w) out.push(`scene "${s.id}" starts at ${t.toFixed(2)}s inside the word w${w.id} "${w.text}" — move it to a word end or sentence gap (e.g. "w${w.id}.end")`);
    }
    const preset = projectCaptionPreset(r.captions, r.brandProfile as Parameters<typeof projectCaptionPreset>[1]);
    const phrases = segmentPhrases(r.words, { ...preset.segment, breaksBefore: r.captions.breaksBefore });
    const kw = new Set(r.captions.keywords);
    for (const p of phrases) {
      const ids = p.wordIds.filter((id) => kw.has(id));
      if (ids.length > 1) {
        const text = p.wordIds.map((id) => r.words.find((w) => w.id === id)?.text ?? "").join(" ");
        out.push(`caption page at ${p.start.toFixed(2)}s "${text}" boxes ${ids.length} keywords (${ids.map((i) => `w${i}`).join(", ")}) — keep one per page`);
      }
    }
  }
  return out;
}
