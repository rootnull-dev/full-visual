/** Pure text parsers for the 5-step flow pages (script sections, brief fields, Instagram post caption). */

/** Narration paragraphs from script.md, grouped by `## Hook / Stake / Body / Payoff / Loop` headings when present. */
export function scriptSections(md: string): Array<{ label: string; text: string }> {
  const clean = md.replace(/<!--[\s\S]*?-->/g, "");
  const out: Array<{ label: string; parts: string[] }> = [];
  let cur: { label: string; parts: string[] } | null = null;
  let para: string[] = [];
  const flush = () => {
    if (para.length) {
      if (!cur) {
        cur = { label: "", parts: [] };
        out.push(cur);
      }
      cur.parts.push(para.join(" ").replace(/\[(?:visual|v|sfx|note):[^\]]*\]/gi, "").replace(/\s+/g, " ").trim());
    }
    para = [];
  };
  for (const line of clean.split(/\r?\n/)) {
    const h = /^##+\s+(.+)$/.exec(line);
    if (h) {
      flush();
      cur = { label: h[1].trim(), parts: [] };
      out.push(cur);
      continue;
    }
    if (/^\s*(#|>|---|\|)/.test(line)) continue;
    if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  const secs = out.filter((s) => s.parts.some(Boolean)).map((s) => ({ label: s.label, text: s.parts.filter(Boolean).join("\n\n") }));
  if (secs.length === 1 && !secs[0].label) {
    // no headings: first paragraph is the hook, the last one is the ending
    const ps = secs[0].text.split("\n\n");
    if (ps.length >= 3) return [{ label: "Hook", text: ps[0] }, { label: "Body", text: ps.slice(1, -1).join("\n\n") }, { label: "Ending", text: ps[ps.length - 1] }];
    return [{ label: "Script", text: secs[0].text }];
  }
  return secs;
}

/** `- **Key:** value` lines from brief.md */
export function briefFields(md: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of md.matchAll(/^\s*[-*]\s+\*\*([^*:]+):?\*\*:?\s*(.+)$/gm)) out[m[1].trim().toLowerCase()] = m[2].trim();
  return out;
}

export function postParts(md: string): { body: string; tags: string[] } {
  const clean = md.replace(/<!--[\s\S]*?-->/g, "").replace(/^#\s.*$/m, "").trim();
  const tags = [...new Set([...clean.matchAll(/(^|\s)(#[\p{L}\p{N}_]+)/gu)].map((m) => m[2]))];
  const body = clean
    .split(/\r?\n/)
    .filter((l) => !/^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(l))
    .join("\n")
    .trim();
  return { body, tags };
}

