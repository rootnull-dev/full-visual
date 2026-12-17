/** Thin client for the workspace server API + live event stream. */
import { useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const errs = Array.isArray(data?.errors) ? `\n• ${(data.errors as string[]).slice(0, 8).join("\n• ")}` : "";
    throw new ApiError(res.status, `${data?.error ?? res.statusText}${errs}`, data ?? {});
  }
  return data as T;
}

export async function uploadAsset(project: string, file: File) {
  const res = await fetch(`/api/projects/${project}/assets?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "upload failed");
  return data as { file: string };
}

export type LiveEvent =
  | { type: "hello"; build: Build }
  | { type: "bundle"; ok: boolean; errors: string[]; at: string; ms: number }
  | { type: "job"; job: Job }
  | { type: "files"; project: string; reason: string }
  | { type: "status"; project: string; status: Status | null }
  | { type: "stills"; project: string }
  | { type: "brands" }
  | { type: "library"; reason?: string };

export type Build = { ok: boolean; errors: string[]; at: string; ms: number };
export type Status = { stage?: string; scene?: string; step: string; progress?: { done: number; total: number }; actor: string; updatedAt: string; done?: boolean };
export type Job = {
  id: string;
  project: string;
  kind: string;
  label: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  progress?: { done: number; total: number; what: string };
  log: string[];
};

/** Number of edits waiting to be written to disk; a live reload waits until they are saved. */
export const pending = { count: 0 };
function reloadWhenSaved() {
  if (pending.count > 0) setTimeout(reloadWhenSaved, 300);
  else location.reload();
}

type Listener = (e: LiveEvent) => void;
const listeners = new Set<Listener>();
let source: EventSource | null = null;
let bootBuildAt: string | null = null;
function connect() {
  if (source) return;
  source = new EventSource("/api/events");
  source.onmessage = (m) => {
    const ev = JSON.parse(m.data) as LiveEvent;
    if (ev.type === "hello") {
      // server restarted with a newer UI build → reload
      if (bootBuildAt && ev.build.at && ev.build.at !== bootBuildAt) location.reload();
      bootBuildAt ??= ev.build.at;
    }
    if (ev.type === "bundle" && ev.ok) reloadWhenSaved(); // incremental UI rebuild finished (scene code / UI changed)
    listeners.forEach((l) => l(ev));
  };
}
export function useLive(fn: Listener) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    connect();
    const l: Listener = (e) => ref.current(e);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
}

/** GET a URL, refetch on demand. */
export function useFetch<T>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    api<T>("GET", url)
      .then((d) => {
        if (alive) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1), setData };
}

export const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
};
export const ago = (iso?: string) => {
  if (!iso) return "";
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return `${Math.max(0, Math.round(s))}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
export const fmtNum = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
