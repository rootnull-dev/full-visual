/** Narration text from script.md: drops headings, HTML comments, [visual notes] and blockquotes. */
export function extractNarration(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\r?\n/)
    .filter((l) => !/^\s*(#|>|---|\|)/.test(l))
    .join("\n")
    .replace(/\[(?:visual|v|sfx|note):[^\]]*\]/gi, "")
    .replace(/\*\*|__|\*|_/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Narration with delivery tags for providers that read them (ElevenLabs v3: `[calm]`, `[whispers]` …).
 * Tags come only from `> voice:` director notes: the bracketed tags of a note are put in front of the spoken
 * block written just above it (`[a] or [b]` keeps the first alternative). Spoken lines stay tag-free, so
 * captions and alignment keep using `extractNarration`, and `stripDeliveryTags(tagged) === plain`.
 */
export function extractTaggedNarration(md: string): string {
  const lines = md.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const out: string[] = [];
  let blockStart = -1; // index in `out` of the first spoken line since the last voice note
  for (const l of lines) {
    const voice = /^\s*>\s*voice:\s*(.*)$/i.exec(l);
    if (voice) {
      const tags: string[] = [];
      const re = /\[[a-z][a-z' -]*\]/gi;
      let m: RegExpExecArray | null;
      let prevEnd = -1;
      while ((m = re.exec(voice[1]))) {
        // "[a] or [b]": keep the first alternative only
        if (!(prevEnd >= 0 && /^\s*or\s*$/i.test(voice[1].slice(prevEnd, m.index)))) tags.push(m[0].toLowerCase());
        prevEnd = m.index + m[0].length;
      }
      if (tags.length && blockStart >= 0) out[blockStart] = `${tags.join(" ")} ${out[blockStart]}`;
      blockStart = -1;
      continue;
    }
    if (/^\s*(#|>|---|\|)/.test(l)) continue;
    if (l.trim() && blockStart < 0) blockStart = out.length;
    out.push(l);
  }
  return extractNarration(out.join("\n"));
}

/** Remove `[tag]` delivery tags (and the space after them) from tagged narration. */
export function stripDeliveryTags(s: string): string {
  return s.replace(/\[[a-z][a-z' -]*\]\s*/gi, "").replace(/[ \t]+\n/g, "\n").trim();
}
