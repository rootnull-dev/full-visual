import React from "react";
import { Waveform, type WaveformProps } from "../diagrams/Waveform";
import { FONT_MONO } from "../../themes/fonts";

export type ScopeChannel = {
  label: string;
  sublabel?: string;
  color: string;
  wave: Omit<WaveformProps, "width" | "height" | "color">;
  /** 0..1 channel visibility */
  opacity?: number;
  readout?: string;
};

/** Multi-channel oscilloscope panel with graticule, channel tags and readouts. */
export const Oscilloscope: React.FC<{ width: number; height: number; channels: ScopeChannel[]; gridOpacity?: number; labelSize?: number }> = ({ width, height, channels, gridOpacity = 1, labelSize = 27 }) => {
  const rowH = height / channels.length;
  const cols = 10;
  return (
    <div style={{ position: "relative", width, height }}>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: gridOpacity }}>
        {Array.from({ length: cols + 1 }).map((_, i) => (
          <line key={`v${i}`} x1={(i / cols) * width} x2={(i / cols) * width} y1={0} y2={height} stroke="rgba(255,255,255,0.05)" strokeWidth={1.5} />
        ))}
        {channels.map((_, i) => (
          <g key={`h${i}`}>
            <line x1={0} x2={width} y1={rowH * i + rowH / 2} y2={rowH * i + rowH / 2} stroke="rgba(255,255,255,0.1)" strokeWidth={1.5} strokeDasharray="4 6" />
            {i > 0 ? <line x1={0} x2={width} y1={rowH * i} y2={rowH * i} stroke="rgba(255,255,255,0.08)" strokeWidth={1.5} /> : null}
          </g>
        ))}
      </svg>
      {channels.map((ch, i) => (
        <div key={ch.label} style={{ position: "absolute", left: 0, top: rowH * i, width, height: rowH, opacity: ch.opacity ?? 1 }}>
          <div style={{ position: "absolute", left: 18, top: 14, display: "flex", alignItems: "center", gap: 10, fontFamily: `"${FONT_MONO}"`, fontSize: labelSize, color: ch.color }}>
            <div style={{ padding: "3px 9px", borderRadius: 6, background: `${ch.color}22`, border: `1px solid ${ch.color}66`, fontWeight: 700 }}>{ch.label}</div>
            {ch.sublabel ? <span style={{ color: "#8C8E97" }}>{ch.sublabel}</span> : null}
          </div>
          {ch.readout ? <div style={{ position: "absolute", right: 18, top: 16, fontFamily: `"${FONT_MONO}"`, fontSize: labelSize, color: "#C9CBD2" }}>{ch.readout}</div> : null}
          <div style={{ position: "absolute", left: 24, top: rowH * 0.18, width: width - 48, height: rowH * 0.74 }}>
            <Waveform width={width - 48} height={rowH * 0.74} color={ch.color} id={`scope-${i}`} {...ch.wave} />
          </div>
        </div>
      ))}
    </div>
  );
};
