/**
 * Real brand / app logo for scenes that name a product (GitHub, Claude, ChatGPT, Gmail …).
 *
 *   <Logo name="github" size={56} />                 full-colour mark as shipped
 *   <Logo name="github" size={56} tile />            on a white rounded app-icon tile (dark marks on dark stages)
 *   <Logo name="x" size={40} tint="white" />         one-colour version (white | black | any CSS colour)
 *
 * Files live in public/logos/<name>.svg and are listed in public/logos/manifest.json — add new ones with
 * `npm run -s fv -- logo add <name>` (search first with `fv logo search <q>`), never by drawing a lookalike.
 * The marks are trademarks of their owners: show them unaltered (no recolouring beyond the owner's own one-colour
 * variant, no distortion, no effects on the mark itself) and only to identify the product the narration names.
 * A name that is not in the manifest renders a red labelled placeholder so it can't slip into a final unnoticed.
 */
import React from "react";
import { Img, staticFile } from "remotion";
import manifest from "../../../public/logos/manifest.json";

const LOGOS = (manifest as { logos: Record<string, { id: string }> }).logos;

export const hasLogo = (name: string) => Boolean(LOGOS[name]);
export const logoSrc = (name: string) => staticFile(`logos/${name}.svg`);

export type LogoProps = {
  name: string;
  /** box size in px (the mark is fitted inside, aspect preserved) */
  size?: number;
  /** one-colour rendering: "white", "black" or any CSS colour (use for monochrome contexts only) */
  tint?: string;
  /** put the mark on a rounded app-icon tile; true = white tile, or a CSS colour */
  tile?: boolean | string;
  /** tile corner radius as a fraction of size (default 0.24) */
  radius?: number;
  /** mark size inside the tile as a fraction of size (default 0.62) */
  inset?: number;
  shadow?: boolean;
  style?: React.CSSProperties;
};

export const Logo: React.FC<LogoProps> = ({ name, size = 48, tint, tile, radius = 0.24, inset = 0.62, shadow, style }) => {
  const markSize = tile ? size * inset : size;
  let mark: React.ReactNode;
  if (!LOGOS[name]) {
    mark = (
      <div style={{ width: markSize, height: markSize, border: "3px dashed #E5484D", borderRadius: 8, color: "#E5484D", fontSize: Math.max(10, markSize * 0.18), fontFamily: "monospace", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", lineHeight: 1.1 }}>
        missing logo: {name}
      </div>
    );
  } else if (tint && tint !== "white" && tint !== "black") {
    // arbitrary one-colour: mask a colour fill with the mark; the hidden Img makes the render wait for the file
    const src = logoSrc(name);
    mark = (
      <div style={{ position: "relative", width: markSize, height: markSize }}>
        <Img src={src} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
        <div style={{ position: "absolute", inset: 0, background: tint, WebkitMaskImage: `url("${src}")`, maskImage: `url("${src}")`, WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center", WebkitMaskSize: "contain", maskSize: "contain" }} />
      </div>
    );
  } else {
    mark = (
      <Img
        src={logoSrc(name)}
        style={{ width: markSize, height: markSize, objectFit: "contain", display: "block", filter: tint === "white" ? "brightness(0) invert(1)" : tint === "black" ? "brightness(0)" : undefined }}
      />
    );
  }
  if (!tile) return <div style={{ width: size, height: size, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", ...style }}>{mark}</div>;
  return (
    <div
      style={{
        width: size, height: size, flex: "none", borderRadius: size * radius, background: tile === true ? "#FFFFFF" : tile,
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: shadow ? "0 6px 18px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(0,0,0,0.06)" : "inset 0 0 0 1px rgba(0,0,0,0.06)",
        ...style,
      }}
    >
      {mark}
    </div>
  );
};

/** small inline "logo + name" chip, e.g. for window title bars and lists */
export const LogoLabel: React.FC<{ name: string; label: string; size?: number; color?: string; gap?: number; font?: string; weight?: number; tint?: string; tile?: boolean | string }> = ({ name, label, size = 36, color = "inherit", gap = 12, font, weight = 600, tint, tile }) => (
  <div style={{ display: "flex", alignItems: "center", gap }}>
    <Logo name={name} size={size} tint={tint} tile={tile} />
    <span style={{ fontSize: size * 0.72, fontWeight: weight, color, fontFamily: font }}>{label}</span>
  </div>
);
