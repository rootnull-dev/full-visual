import React from "react";
import { FONT_MONO } from "../../themes/fonts";
import { AppWindow } from "./AppWindow";

/**
 * Minimal text editor window with line numbers, typed text and a blinking caret. `text` is whatever the scene has
 * typed so far (use typed()/typedUntil() from animation/motion); `highlight` marks the last N characters.
 */
export const TextEditor: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  title?: string;
  lines: string[];
  frame: number;
  fontSize?: number;
  highlightLast?: number;
  highlightColor?: string;
  status?: string;
  statusColor?: string;
}> = ({ x, y, width, height, title = "notes.txt", lines, frame, fontSize = 44, highlightLast = 0, highlightColor = "#56C98B", status, statusColor }) => {
  const caretOn = Math.floor(frame / 15) % 2 === 0;
  return (
    <AppWindow x={x} y={y} width={width} height={height} title={title} status={status} statusColor={statusColor}>
      <div style={{ padding: "26px 28px", fontFamily: `"${FONT_MONO}"`, fontSize, lineHeight: 1.5, color: "#E9EBF0" }}>
        {lines.map((line, i) => {
          const last = i === lines.length - 1;
          const plain = last && highlightLast > 0 ? line.slice(0, Math.max(0, line.length - highlightLast)) : line;
          const hi = last && highlightLast > 0 ? line.slice(Math.max(0, line.length - highlightLast)) : "";
          return (
            <div key={i} style={{ display: "flex", whiteSpace: "pre" }}>
              <span style={{ width: fontSize * 1.4, color: "#4E525D", fontSize: fontSize * 0.7, paddingTop: fontSize * 0.18 }}>{i + 1}</span>
              <span>{plain}</span>
              {hi ? <span style={{ color: "#06140D", background: highlightColor, borderRadius: 6, padding: "0 4px" }}>{hi}</span> : null}
              {last ? <span style={{ display: "inline-block", width: fontSize * 0.08, height: fontSize * 1.1, marginLeft: 3, marginTop: fontSize * 0.15, background: highlightColor, opacity: caretOn ? 1 : 0 }} /> : null}
            </div>
          );
        })}
      </div>
    </AppWindow>
  );
};
