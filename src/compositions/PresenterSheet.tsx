import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { blinkAt, POSES, PresenterFigure, type Expression } from "../components/characters/Presenter";
import "../themes/fonts";

/** QA sheet: every pose and expression of the original presenter rig. */
export const PresenterSheet: React.FC = () => {
  const frame = useCurrentFrame();
  const poses = Object.keys(POSES) as Array<keyof typeof POSES>;
  const exprs: Expression[] = ["neutral", "smile", "surprised", "skeptical", "excited"];
  return (
    <AbsoluteFill style={{ background: "#101116", flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start", padding: 20, gap: 8 }}>
      {poses.map((p, i) => (
        <div key={p} style={{ width: 300, height: 500, position: "relative", background: "#17181E", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ position: "absolute", bottom: -60, left: 50 }}>
            <PresenterFigure size={220} state={{ from: p, to: p, t: 1, expression: exprs[i % exprs.length], mouth: (frame % 20) / 20 > 0.5 ? 0.7 : 0.1, blink: blinkAt(frame, 30, i), frame, cardText: "YES" }} />
          </div>
          <div style={{ position: "absolute", top: 10, left: 12, color: "#ddd", fontFamily: '"Google Sans"', fontSize: 22 }}>{p} · {exprs[i % exprs.length]}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
