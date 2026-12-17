import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { BrandLines } from "../../schemas/brand";
import { FONT_MONO } from "../../themes/fonts";
import { BrandBackdrop, useSvgId, withAlpha, type BrandLookValue } from "./BrandLook";
import type { BrandStyleDef, StyleTreatment } from "./brandStyles";

const rgb01 = (hex: string) => {
  const m = /^#([0-9a-f]{6})/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => Math.round(v * 1000) / 1000);
};
const tint = (p: number, a: number) => Math.round((p + (a - p) * 0.35) * 1000) / 1000;
const LUM = "0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0";
/** line weight → (edge gain, dilate radius in design px) */
const WEIGHT: Record<BrandLines, { gain: number; dilate: number }> = { light: { gain: 5, dilate: 0 }, medium: { gain: 6, dilate: 0.8 }, bold: { gain: 7, dilate: 1.5 } };

/**
 * SVG filter for a style treatment. Line-based treatments extract luminance edges (|Laplacian|) from the scene, so
 * flat fills and backgrounds vanish and only contours remain, recoloured in the brand ink. The duotone maps the
 * scene's luminance onto paper → accent → ink. Applied with CSS `filter: url(#id)` around each scene.
 */
export const StyleFilter: React.FC<{ id: string; treatment: StyleTreatment; look: BrandLookValue; scale: number }> = ({ id, treatment, look, scale }) => {
  if (treatment === "none") return null;
  const fill = treatment === "glow" ? 0.4 : treatment === "chalk" ? 0.3 : 0.45;
  const [ir, ig, ib] = rgb01(look.ink);
  const w = WEIGHT[look.lines];
  const common = { x: "0", y: "0", width: "100%", height: "100%", colorInterpolationFilters: "sRGB" as const };
  if (treatment === "duotone") {
    const p = rgb01(look.paper);
    const a = rgb01(look.accent ?? look.ink);
    const k = rgb01(look.ink);
    return (
      <filter id={id} {...common}>
        <feColorMatrix in="SourceGraphic" type="matrix" values={LUM} result="g" />
        <feComponentTransfer in="g" result="d">
          <feFuncR type="table" tableValues={`${p[0]} ${tint(p[0], a[0])} ${a[0]} ${k[0]}`} />
          <feFuncG type="table" tableValues={`${p[1]} ${tint(p[1], a[1])} ${a[1]} ${k[1]}`} />
          <feFuncB type="table" tableValues={`${p[2]} ${tint(p[2], a[2])} ${a[2]} ${k[2]}`} />
        </feComponentTransfer>
        <feComposite in="d" in2="SourceAlpha" operator="in" result="duo" />
        {/* ink contours so dark-on-dark objects (which land on the paper tone) still read */}
        <feFlood floodColor="#000000" result="bk" />
        <feComposite in="SourceGraphic" in2="bk" operator="over" result="flat" />
        <feColorMatrix in="flat" type="matrix" values={LUM} result="gl" />
        <feConvolveMatrix in="gl" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" edgeMode="duplicate" result="e1" />
        <feConvolveMatrix in="gl" order="3" kernelMatrix="1 1 1 1 -8 1 1 1 1" preserveAlpha="true" edgeMode="duplicate" result="e2" />
        <feComposite in="e1" in2="e2" operator="arithmetic" k2="1" k3="1" result="e" />
        <feColorMatrix in="e" type="matrix" values={`0 0 0 0 ${k[0]}  0 0 0 0 ${k[1]}  0 0 0 0 ${k[2]}  4 0 0 0 -0.3`} result="ln" />
        <feComponentTransfer in="ln" result="ln2">
          <feFuncA type="linear" slope="0.7" />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode in="duo" />
          <feMergeNode in="ln2" />
        </feMerge>
      </filter>
    );
  }
  const edges = (
    <>
      <feFlood floodColor="#000000" result="bk" />
      <feComposite in="SourceGraphic" in2="bk" operator="over" result="flat" />
      <feColorMatrix in="flat" type="matrix" values={LUM} result="g" />
      <feConvolveMatrix in="g" order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" edgeMode="duplicate" result="e1" />
      <feConvolveMatrix in="g" order="3" kernelMatrix="1 1 1 1 -8 1 1 1 1" preserveAlpha="true" edgeMode="duplicate" result="e2" />
      <feComposite in="e1" in2="e2" operator="arithmetic" k2="1" k3="1" result="e" />
      <feColorMatrix in="e" type="matrix" values={`0 0 0 0 ${ir}  0 0 0 0 ${ig}  0 0 0 0 ${ib}  ${w.gain} 0 0 0 -0.32`} result="ln0" />
      {w.dilate > 0 ? <feMorphology in="ln0" operator="dilate" radius={w.dilate * scale} result="ln1" /> : <feOffset in="ln0" dx="0" dy="0" result="ln1" />}
      {/* soft ink fill of the scene's bright areas (text, lit faces) so small labels stay readable inside outlines */}
      <feColorMatrix in="g" type="matrix" values={`0 0 0 0 ${ir}  0 0 0 0 ${ig}  0 0 0 0 ${ib}  ${fill} 0 0 0 ${-fill * 0.25}`} result="fl" />
      <feMerge result="ln">
        <feMergeNode in="fl" />
        <feMergeNode in="ln1" />
      </feMerge>
    </>
  );
  if (treatment === "line") return <filter id={id} {...common}>{edges}</filter>;
  if (treatment === "glow")
    return (
      <filter id={id} {...common}>
        {edges}
        <feGaussianBlur in="ln" stdDeviation={9 * scale} result="b1" />
        <feGaussianBlur in="ln" stdDeviation={2.5 * scale} result="b2" />
        <feMerge>
          <feMergeNode in="b1" />
          <feMergeNode in="b1" />
          <feMergeNode in="b2" />
          <feMergeNode in="ln" />
        </feMerge>
      </filter>
    );
  // chalk: thicker strokes, low-frequency wobble, high-frequency grain eating into the stroke
  return (
    <filter id={id} {...common}>
      {edges}
      <feMorphology in="ln" operator="dilate" radius={1.2 * scale} result="thick" />
      <feTurbulence type="fractalNoise" baseFrequency={0.018 / scale} numOctaves="2" seed="7" result="wob" />
      <feDisplacementMap in="thick" in2="wob" scale={7 * scale} xChannelSelector="R" yChannelSelector="G" result="wobbly" />
      <feTurbulence type="fractalNoise" baseFrequency={0.85 / scale} numOctaves="1" seed="3" result="n" />
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3.2 0 0 0 -1.05" result="grain" />
      <feComposite in="wobbly" in2="grain" operator="in" />
    </filter>
  );
};

/** Paper + pattern + style texture under all scenes (only when a treatment makes Stage transparent). */
export const StyleBackdrop: React.FC<{ style: BrandStyleDef; look: BrandLookValue }> = ({ style, look }) => {
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  return (
    <AbsoluteFill style={{ background: look.paper }}>
      <BrandBackdrop look={look} width={width} height={height} />
      {style.ornaments === "chalk" ? <ChalkBoard width={width} height={height} ink={look.ink} k={k} /> : null}
      {style.ornaments === "neon" ? (
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 40% at 50% 104%, ${withAlpha(look.accent ?? look.ink, 0.16)} 0%, transparent 70%), radial-gradient(ellipse 80% 30% at 50% -6%, ${withAlpha(look.ink, 0.1)} 0%, transparent 70%)` }} />
      ) : null}
    </AbsoluteFill>
  );
};

const ChalkBoard: React.FC<{ width: number; height: number; ink: string; k: number }> = ({ width, height, ink, k }) => {
  const fid = useSvgId("fvchalk");
  return (
  <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
    <filter id={fid} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency={0.004 / k} numOctaves="3" seed="11" />
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.9 0 0 0 -0.38" />
    </filter>
    <rect width={width} height={height} filter={`url(#${fid})`} opacity={0.22} />
    {/* eraser sweeps */}
    {[0.22, 0.58, 0.81].map((y, i) => (
      <ellipse key={i} cx={width * (0.3 + i * 0.22)} cy={height * y} rx={width * 0.42} ry={60 * k} fill={withAlpha(ink, 0.035)} transform={`rotate(${-6 + i * 5} ${width * (0.3 + i * 0.22)} ${height * y})`} />
    ))}
  </svg>
  );
};

/**
 * Style furniture drawn above scenes and below captions/presenter: hairline frame, blueprint title block + ruler +
 * registration marks, neon scanlines, print registration marks + ink swatches + grain. Kept out of the caption band.
 */
export const StyleOrnaments: React.FC<{ style: BrandStyleDef; look: BrandLookValue; title: string; scenes: Array<{ startFrame: number; endFrame: number }> }> = ({ style, look, title, scenes }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const grainId = useSvgId("fvgrain");
  const k = width / 1080;
  const ink = look.ink;
  const accent = look.accent ?? ink;
  const sheet = Math.max(0, scenes.findIndex((s) => frame >= s.startFrame && frame < s.endFrame)) + 1;
  const mono = { fontFamily: `"${FONT_MONO}"`, fontSize: 15 * k, letterSpacing: "0.08em" } as const;
  if (style.ornaments === "none") return null;
  const corner = (x: number, y: number, sx: number, sy: number, key: string, color: string, len = 34) => (
    <path key={key} d={`M ${x} ${y + sy * len * k} L ${x} ${y} L ${x + sx * len * k} ${y}`} fill="none" stroke={color} strokeWidth={2 * k} />
  );
  const reg = (cx: number, cy: number, key: string, color: string) => (
    <g key={key} stroke={color} strokeWidth={1.6 * k} fill="none">
      <circle cx={cx} cy={cy} r={12 * k} />
      <line x1={cx - 20 * k} x2={cx + 20 * k} y1={cy} y2={cy} />
      <line y1={cy - 20 * k} y2={cy + 20 * k} x1={cx} x2={cx} />
    </g>
  );
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} data-fv-layer="style-ornaments">
      {style.ornaments === "frame" ? (
        <g>
          <rect x={36 * k} y={36 * k} width={width - 72 * k} height={height - 72 * k} fill="none" stroke={withAlpha(ink, 0.28)} strokeWidth={1.5 * k} />
          <text x={width - 56 * k} y={78 * k} textAnchor="end" fill={withAlpha(ink, 0.55)} style={mono}>
            FIG. {String(sheet).padStart(2, "0")}
          </text>
        </g>
      ) : null}
      {style.ornaments === "blueprint" ? (
        <g>
          <rect x={26 * k} y={26 * k} width={width - 52 * k} height={height - 52 * k} fill="none" stroke={withAlpha(ink, 0.5)} strokeWidth={2 * k} />
          <rect x={38 * k} y={38 * k} width={width - 76 * k} height={height - 76 * k} fill="none" stroke={withAlpha(ink, 0.25)} strokeWidth={1 * k} />
          {/* left ruler */}
          {Array.from({ length: Math.floor((height - 400 * k) / (24 * k)) }).map((_, i) => {
            const y = 200 * k + i * 24 * k;
            const major = i % 10 === 0;
            return (
              <g key={i}>
                <line x1={38 * k} x2={(major ? 62 : 50) * k} y1={y} y2={y} stroke={withAlpha(ink, major ? 0.6 : 0.35)} strokeWidth={1.2 * k} />
                {major ? (
                  <text x={68 * k} y={y + 5 * k} fill={withAlpha(ink, 0.55)} style={{ ...mono, fontSize: 12 * k }}>
                    {i * 24}
                  </text>
                ) : null}
              </g>
            );
          })}
          {reg(70 * k, height - 70 * k, "r1", withAlpha(ink, 0.5))}
          {reg(width - 70 * k, height - 70 * k, "r2", withAlpha(ink, 0.5))}
          {/* title block */}
          <g transform={`translate(${width - 420 * k}, ${52 * k})`}>
            <rect width={372 * k} height={96 * k} fill={withAlpha(look.paper, 0.6)} stroke={withAlpha(ink, 0.6)} strokeWidth={1.5 * k} />
            <line x1={0} x2={372 * k} y1={48 * k} y2={48 * k} stroke={withAlpha(ink, 0.4)} strokeWidth={1 * k} />
            <line x1={240 * k} x2={240 * k} y1={48 * k} y2={96 * k} stroke={withAlpha(ink, 0.4)} strokeWidth={1 * k} />
            <text x={14 * k} y={31 * k} fill={ink} style={mono}>
              {title.toUpperCase().slice(0, 30)}
            </text>
            <text x={14 * k} y={79 * k} fill={withAlpha(ink, 0.75)} style={mono}>
              SCALE 1:1 · DWG FV
            </text>
            <text x={254 * k} y={79 * k} fill={accent} style={mono}>
              SHEET {String(sheet).padStart(2, "0")}/{String(scenes.length).padStart(2, "0")}
            </text>
          </g>
        </g>
      ) : null}
      {style.ornaments === "neon" ? (
        <g opacity={0.5}>
          {Array.from({ length: Math.ceil(height / (6 * k)) }).map((_, i) => (
            <line key={i} x1={0} x2={width} y1={i * 6 * k} y2={i * 6 * k} stroke="#000000" strokeOpacity={0.22} strokeWidth={2 * k} />
          ))}
          {[corner(40 * k, 40 * k, 1, 1, "c1", accent), corner(width - 40 * k, 40 * k, -1, 1, "c2", accent)]}
        </g>
      ) : null}
      {style.ornaments === "print" ? (
        <g>
          <filter id={grainId} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency={0.75 / k} numOctaves="2" seed={frame % 4} />
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.4 0 0 0 -0.55" />
          </filter>
          <rect width={width} height={height} filter={`url(#${grainId})`} opacity={0.18} />
          {reg(64 * k, 64 * k, "r1", withAlpha(ink, 0.6))}
          {reg(width - 64 * k, 64 * k, "r2", withAlpha(ink, 0.6))}
          <g transform={`translate(${width / 2 - 66 * k}, ${46 * k})`}>
            {[look.paper, accent, ink].map((c, i) => (
              <rect key={i} x={i * 46 * k} width={40 * k} height={22 * k} fill={c} stroke={withAlpha(ink, 0.5)} strokeWidth={1 * k} />
            ))}
          </g>
        </g>
      ) : null}
    </svg>
  );
};
