/** Shared UI primitives for the workspace. */
import React, { useEffect, useRef, useState } from "react";
import type { Meta } from "./model";

export const MetaContext = React.createContext<Meta | null>(null);
export const useMeta = () => React.useContext(MetaContext);

export const STAGE_LABEL: Record<string, string> = { idea: "Idea", research: "Research", script: "Script", voice: "Voice", storyboard: "Storyboard", build: "Build", review: "Review", final: "Final" };

export function usePath() {
  const [p, setP] = useState(location.pathname);
  useEffect(() => {
    const on = () => setP(location.pathname);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return p;
}
export function navigate(to: string) {
  history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
export const Link: React.FC<{ to: string; className?: string; children: React.ReactNode; title?: string }> = ({ to, className, children, title }) => (
  <a
    href={to}
    className={className}
    title={title}
    onClick={(e) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      navigate(to);
    }}
  >
    {children}
  </a>
);

/** Sentence case for labels written in lower case ("title" → "Title"). */
export const sentence = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; wide?: boolean }> = ({ label, hint, children, wide }) => (
  <label className={`field ${wide ? "wide" : ""}`}>
    <span className="field-label">
      {sentence(label)}
      {hint ? <em>{hint}</em> : null}
    </span>
    {children}
  </label>
);

/** Text input that commits on change (parent debounces saving). */
export const TextIn: React.FC<{ value: string | undefined; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; rows?: number; mono?: boolean; disabled?: boolean }> = ({ value, onChange, placeholder, multiline, rows = 3, mono, disabled }) =>
  multiline ? (
    <textarea className={mono ? "mono" : ""} value={value ?? ""} placeholder={placeholder} rows={rows} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input className={mono ? "mono" : ""} value={value ?? ""} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
  );

export const NumIn: React.FC<{ value: number | undefined; onChange: (v: number | undefined) => void; min?: number; max?: number; step?: number; slider?: boolean; disabled?: boolean; placeholder?: string }> = ({ value, onChange, min, max, step = 1, slider, disabled, placeholder }) => {
  const [txt, setTxt] = useState(value === undefined ? "" : String(value));
  useEffect(() => setTxt(value === undefined ? "" : String(value)), [value]);
  return (
    <div className="num">
      {slider && min !== undefined && max !== undefined ? <input type="range" min={min} max={max} step={step} value={value ?? min} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} /> : null}
      <input
        type="number"
        value={txt}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          setTxt(e.target.value);
          if (e.target.value === "") onChange(undefined);
          else if (!Number.isNaN(Number(e.target.value))) onChange(Number(e.target.value));
        }}
      />
    </div>
  );
};

export const ColorIn: React.FC<{ value: string | undefined; onChange: (v: string) => void; disabled?: boolean; allowEmpty?: boolean }> = ({ value, onChange, disabled, allowEmpty }) => (
  <div className="color">
    <input type="color" value={/^#[0-9a-fA-F]{6}/.test(value ?? "") ? (value ?? "").slice(0, 7) : "#000000"} disabled={disabled} onChange={(e) => onChange(e.target.value.toUpperCase())} />
    <input className="mono" value={value ?? ""} disabled={disabled} placeholder={allowEmpty ? "(default)" : ""} onChange={(e) => onChange(e.target.value)} />
  </div>
);

export const Select: React.FC<{ value: string | undefined; options: Array<string | { value: string; label: string }>; onChange: (v: string) => void; disabled?: boolean; empty?: string }> = ({ value, options, onChange, disabled, empty }) => (
  <select value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
    {empty !== undefined ? <option value="">{empty}</option> : null}
    {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

export const Toggle: React.FC<{ value: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }> = ({ value, onChange, label, disabled }) => (
  <button type="button" className={`toggle ${value ? "on" : ""}`} disabled={disabled} onClick={() => onChange(!value)}>
    <i />
    {label ? <span>{label}</span> : null}
  </button>
);

export const Badge: React.FC<{ kind?: "ok" | "warn" | "err" | "info" | "muted"; children: React.ReactNode; title?: string }> = ({ kind = "muted", children, title }) => (
  <span className={`badge ${kind}`} title={title}>
    {children}
  </span>
);

export const ApprovalBadge: React.FC<{ state?: { state: string; at?: string } }> = ({ state }) =>
  !state || state.state === "none" ? <Badge>Not approved</Badge> : state.state === "approved" ? <Badge kind="ok">Approved</Badge> : <Badge kind="warn" title="the approved content changed since">Stale</Badge>;

export const Progress: React.FC<{ done: number; total: number }> = ({ done, total }) => (
  <div className="bar">
    <i style={{ width: `${(100 * done) / Math.max(1, total)}%` }} />
  </div>
);

/** Debounced value callback (for autosave). */
export function useDebounced<T>(fn: (v: T) => void, ms: number) {
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const f = useRef(fn);
  f.current = fn;
  return (v: T) => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => f.current(v), ms);
  };
}

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="empty">{children}</div>;

export const Tabs: React.FC<{ tabs: Array<{ id: string; label: React.ReactNode }>; value: string; onChange: (id: string) => void }> = ({ tabs, value, onChange }) => (
  <div className="tabs">
    {tabs.map((t) => (
      <button key={t.id} type="button" className={t.id === value ? "active" : ""} onClick={() => onChange(t.id)}>
        {t.label}
      </button>
    ))}
  </div>
);
