import React from "react";
import { AbsoluteFill } from "remotion";
import type { ResolvedProject } from "../storyboard/timeline";
import { Production } from "./Production";
import { PROJECTS } from "../generated/projects";
import { FONT_MONO, FONT_SANS } from "../themes/fonts";
import { REFERENCE_THEME, THEMES } from "../themes/tokens";

/**
 * Cover image (`fv cover <id>`): one real frame of the video with the captions swapped for a large title. The
 * composition is as long as the video and `fv cover` renders it at the chosen frame (a 1-frame composition would
 * clip every scene Sequence). It is drawn by the same Production composition, so the cover always matches the reel and the
 * brand (colours, watermark handle, presenter). Title and kicker stay inside the centre 3:4 area (y 240–1680) that
 * Instagram shows on the profile grid.
 */
export type CoverProps = {
  /** staged project id */
  projectId: string;
  /** headline; "\n" forces a line break. Empty = frame only */
  title: string;
  /** word or phrase inside the title drawn in the accent box */
  highlight?: string;
  /** small mono line above the title */
  kicker?: string;
  /** top of the title block in px (default 300) */
  titleY?: number;
  /** 0..1 strength of the scrim behind the title (default 0.92) */
  scrim?: number;
};

export const COVER_DEFAULTS: CoverProps = { projectId: "", title: "" };

const sizeFor = (title: string) => {
  const longest = Math.max(...title.split("\n").map((l) => l.length), 1);
  const n = title.replace(/\n/g, " ").length;
  if (longest <= 12 && n <= 26) return 128;
  if (n <= 34) return 108;
  if (n <= 52) return 92;
  return 78;
};

const hex = (c: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return `rgba(8,8,12,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Split the title around the (case-insensitive) highlight phrase, keeping line breaks. */
const Title: React.FC<{ text: string; highlight?: string; accent: string; onAccent: string }> = ({ text, highlight, accent, onAccent }) => {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, li) => {
        const i = highlight ? line.toLowerCase().indexOf(highlight.toLowerCase()) : -1;
        return (
          <div key={li}>
            {i < 0 ? (
              line
            ) : (
              <>
                {line.slice(0, i)}
                <span style={{ display: "inline-block", background: accent, color: onAccent, padding: "0 22px", borderRadius: 14, margin: "0 2px" }}>{line.slice(i, i + highlight!.length)}</span>
                {line.slice(i + highlight!.length)}
              </>
            )}
          </div>
        );
      })}
    </>
  );
};

const luminance = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

export const Cover: React.FC<CoverProps> = ({ projectId, title, highlight, kicker, titleY = 300, scrim = 0.92 }) => {
  const project = PROJECTS.find((p) => p.id === projectId) as ResolvedProject | undefined;
  if (!project) return <AbsoluteFill style={{ background: "#08080C", color: "#fff", fontFamily: FONT_SANS, fontSize: 48, padding: 80 }}>{`Project "${projectId}" is not staged. Run: fv stage ${projectId}`}</AbsoluteFill>;
  const base = THEMES[project.style] ?? REFERENCE_THEME;
  const color = { ...base.color, ...(project.brandProfile?.colors ?? {}) };
  const still: ResolvedProject = { ...project, captions: { ...project.captions, enabled: false }, narration: null, music: null, sfx: [] };
  const fontSize = sizeFor(title);
  const onAccent = luminance(color.accent) > 0.5 ? "#08080C" : "#FFFFFF";
  const hasTitle = title.trim().length > 0;
  return (
    <AbsoluteFill style={{ background: color.bg }}>
      <Production project={still} />
      {hasTitle ? (
        <>
          <AbsoluteFill style={{ background: `linear-gradient(180deg, ${hex(color.bg, scrim)} 0px, ${hex(color.bg, scrim)} ${titleY + 300}px, ${hex(color.bg, 0)} ${titleY + 560}px)` }} />
          <div style={{ position: "absolute", left: 70, right: 70, top: titleY, textAlign: "center", fontFamily: FONT_SANS }}>
            {kicker ? (
              <div style={{ fontFamily: FONT_MONO, fontWeight: 600, fontSize: 30, letterSpacing: "0.18em", textTransform: "uppercase", color: color.accent, marginBottom: 26 }}>
                <span style={{ display: "inline-block", width: 44, height: 6, background: color.accent, verticalAlign: "middle", marginRight: 18 }} />
                {kicker}
              </div>
            ) : null}
            <div style={{ fontWeight: 800, fontSize, lineHeight: 1.07, letterSpacing: "-0.02em", color: color.ink, textWrap: "balance" as never }}>
              <Title text={title} highlight={highlight} accent={color.accent} onAccent={onAccent} />
            </div>
          </div>
        </>
      ) : null}
    </AbsoluteFill>
  );
};
