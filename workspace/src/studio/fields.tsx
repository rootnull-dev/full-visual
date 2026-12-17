import React, { useEffect, useState } from "react";
import { refLabel, type Word } from "../model";
import { refForTime } from "../model";

/** Time-ref text form: 12 / 1.5s / w12 / w12.end+0.1 / scene.start+0.2 */
export function formatRef(ref: unknown): string {
  if (ref === undefined || ref === null) return "";
  if (typeof ref === "number") return String(ref);
  if (typeof ref === "string") return ref;
  if (typeof ref === "object" && ref && "scene" in ref) {
    const r = ref as { scene: string; offset?: number };
    return `scene.${r.scene}${r.offset ? (r.offset > 0 ? `+${r.offset}` : String(r.offset)) : ""}`;
  }
  if (typeof ref === "object" && ref && "word" in ref) {
    const r = ref as { word: number; edge?: string; offset?: number };
    return `w${r.word}${r.edge === "end" ? ".end" : ""}${r.offset ? (r.offset > 0 ? `+${r.offset}` : String(r.offset)) : ""}`;
  }
  return JSON.stringify(ref);
}
export function parseRef(s: string): unknown | undefined {
  const t = s.trim();
  if (!t) return undefined;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = /^scene\.(start|end)([+-]\d*\.?\d+)?$/.exec(t);
  if (m) return { scene: m[1], offset: m[2] ? Number(m[2]) : 0 };
  return t;
}
const REF_RE = /^(\d+(\.\d+)?s?|w\d+(\.(start|end))?([+-]\d*\.?\d+)?|scene\.(start|end)([+-]\d*\.?\d+)?)$/;

export const RefIn: React.FC<{ value: unknown; onChange: (v: unknown) => void; words: Word[]; playheadSec: number; disabled?: boolean; allowEmpty?: boolean }> = ({ value, onChange, words, playheadSec, disabled, allowEmpty }) => {
  const [txt, setTxt] = useState(formatRef(value));
  useEffect(() => setTxt(formatRef(value)), [value]);
  const ok = (allowEmpty && !txt.trim()) || REF_RE.test(txt.trim());
  return (
    <div className="ref-in">
      <input
        className={`mono ${ok ? "" : "bad"}`}
        value={txt}
        disabled={disabled}
        placeholder={allowEmpty ? "(default)" : "w12 / 1.5s"}
        onChange={(e) => {
          setTxt(e.target.value);
          const t = e.target.value.trim();
          if (!t && allowEmpty) onChange(undefined);
          else if (REF_RE.test(t)) onChange(parseRef(t));
        }}
      />
      <button type="button" className="small" disabled={disabled} title="pin to the word at the playhead" onClick={() => onChange(refForTime(playheadSec, words))}>
        ⌖ playhead
      </button>
      <span className="ref-label small muted">{refLabel(value, words)}</span>
    </div>
  );
};

export const JsonIn: React.FC<{ value: unknown; onChange: (v: unknown) => void; rows?: number; disabled?: boolean }> = ({ value, onChange, rows = 8, disabled }) => {
  const [txt, setTxt] = useState(JSON.stringify(value ?? {}, null, 2));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setTxt(JSON.stringify(value ?? {}, null, 2)), [value]);
  return (
    <div>
      <textarea
        className="mono"
        rows={rows}
        value={txt}
        disabled={disabled}
        onChange={(e) => {
          setTxt(e.target.value);
          try {
            onChange(JSON.parse(e.target.value));
            setErr(null);
          } catch (x) {
            setErr((x as Error).message);
          }
        }}
      />
      {err ? <div className="err small">{err}</div> : null}
    </div>
  );
};
