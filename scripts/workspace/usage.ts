/**
 * Resource monitor data for the workspace: real numbers only, nothing estimated that isn't labelled as such.
 *
 *  - Claude Code tokens: summed from the local transcripts in ~/.claude/projects/<dir>/<session>.jsonl
 *    (assistant messages' `message.usage`, de-duplicated by message id). A session counts for this studio when its
 *    working directory is inside the studio ("cwd") or, otherwise, when its transcript mentions the studio path
 *    ("mentions" — e.g. a session started elsewhere that worked on these files). Both are reported separately.
 *    No dollar cost is computed for Claude tokens: subscription plans don't bill per token and the plan isn't known here.
 *  - Codex tokens: the last cumulative `token_count` event of each ~/.codex/sessions rollout file, same attribution.
 *  - Paid API spend: cache/usage-ledger.jsonl, appended by the TTS providers on every paid call (estimated USD
 *    from the provider's published per-character rate at the time the call was made).
 *  - Render/job history: cache/workspace-jobs.jsonl written by the workspace job runner.
 *
 * Transcript scanning is incremental: a file is re-read only when its size or mtime changes (index in cache/usage-index.json),
 * and files that never mention the studio path are skipped after a cheap substring check.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type Tok = { input: number; output: number; cacheWrite: number; cacheRead: number; messages: number };
type FileEntry = {
  size: number;
  mtime: number;
  relevant: boolean;
  tool: "claude" | "codex";
  session?: string;
  cwd?: string;
  attribution?: "cwd" | "mentions";
  first?: string;
  last?: string;
  models?: Record<string, Tok>;
  /** per-day totals (UTC date) */
  days?: Record<string, Tok>;
};
type Index = { version: 2; root: string; files: Record<string, FileEntry> };

const zero = (): Tok => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0, messages: 0 });
const add = (a: Tok, b: Partial<Tok>) => {
  a.input += b.input ?? 0;
  a.output += b.output ?? 0;
  a.cacheWrite += b.cacheWrite ?? 0;
  a.cacheRead += b.cacheRead ?? 0;
  a.messages += b.messages ?? 0;
};

function walk(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 6 || !fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out, depth + 1);
    else if (e.name.endsWith(".jsonl")) out.push(f);
  }
  return out;
}

async function scanClaude(file: string, root: string, base: FileEntry): Promise<FileEntry> {
  const text = await fs.promises.readFile(file, "utf8");
  if (!text.includes(root)) return { ...base, relevant: false };
  const seen = new Set<string>();
  const models: Record<string, Tok> = {};
  const days: Record<string, Tok> = {};
  let cwd: string | undefined;
  let session: string | undefined;
  let first: string | undefined;
  let last: string | undefined;
  for (const line of text.split("\n")) {
    if (!line.includes('"usage"') && cwd) continue;
    let d: { cwd?: string; sessionId?: string; timestamp?: string; type?: string; message?: { id?: string; model?: string; usage?: Record<string, number> } };
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    cwd ??= d.cwd;
    session ??= d.sessionId;
    const u = d.message?.usage;
    if (d.type !== "assistant" || !u || !d.message?.id || seen.has(d.message.id)) continue;
    seen.add(d.message.id);
    const t = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, messages: 1 };
    const model = d.message.model ?? "unknown";
    if (model === "<synthetic>") continue;
    add((models[model] ??= zero()), t);
    const day = (d.timestamp ?? "").slice(0, 10) || "unknown";
    add((days[day] ??= zero()), t);
    if (d.timestamp) {
      if (!first || d.timestamp < first) first = d.timestamp;
      if (!last || d.timestamp > last) last = d.timestamp;
    }
  }
  const inside = !!cwd && (cwd === root || cwd.startsWith(root + path.sep));
  return { ...base, relevant: Object.keys(models).length > 0, session, cwd, attribution: inside ? "cwd" : "mentions", first, last, models, days };
}

async function scanCodex(file: string, root: string, base: FileEntry): Promise<FileEntry> {
  const text = await fs.promises.readFile(file, "utf8");
  if (!text.includes(root)) return { ...base, relevant: false };
  let cwd: string | undefined;
  let session: string | undefined;
  let model = "codex";
  let total: Record<string, number> | null = null;
  let first: string | undefined;
  let last: string | undefined;
  for (const line of text.split("\n")) {
    if (!line.includes("session_meta") && !line.includes("token_count") && !line.includes("turn_context")) continue;
    let d: { timestamp?: string; type?: string; payload?: Record<string, unknown> };
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    if (d.type === "session_meta") {
      cwd ??= d.payload?.cwd as string | undefined;
      session ??= d.payload?.id as string | undefined;
    }
    if (d.type === "turn_context" && typeof d.payload?.model === "string") model = d.payload.model;
    const info = (d.payload as { type?: string; info?: { total_token_usage?: Record<string, number> } } | undefined)?.info;
    if ((d.payload as { type?: string })?.type === "token_count" && info?.total_token_usage) {
      total = info.total_token_usage;
      if (d.timestamp) {
        first ??= d.timestamp;
        last = d.timestamp;
      }
    }
  }
  if (!total) return { ...base, relevant: false };
  const cached = total.cached_input_tokens ?? 0;
  const t: Tok = { input: (total.input_tokens ?? 0) - cached, output: total.output_tokens ?? 0, cacheWrite: total.cache_write_input_tokens ?? 0, cacheRead: cached, messages: 0 };
  const inside = !!cwd && (cwd === root || cwd.startsWith(root + path.sep));
  return { ...base, relevant: true, session, cwd, attribution: inside ? "cwd" : "mentions", first, last, models: { [model]: t }, days: { [(last ?? "unknown").slice(0, 10)]: t } };
}

let scanning: Promise<void> | null = null;
let lastScan: { at: string; ms: number; files: number; read: number } | null = null;

async function refresh(root: string, indexFile: string) {
  const t0 = Date.now();
  let index: Index = { version: 2, root, files: {} };
  try {
    const old = JSON.parse(fs.readFileSync(indexFile, "utf8")) as Index;
    if (old.version === 2 && old.root === root) index = old;
  } catch {
    /* first scan */
  }
  const claude = walk(path.join(os.homedir(), ".claude", "projects")).map((f) => ({ f, tool: "claude" as const }));
  const codex = walk(path.join(os.homedir(), ".codex", "sessions")).map((f) => ({ f, tool: "codex" as const }));
  const next: Record<string, FileEntry> = {};
  let read = 0;
  for (const { f, tool } of [...claude, ...codex]) {
    let st: fs.Stats;
    try {
      st = fs.statSync(f);
    } catch {
      continue;
    }
    const prev = index.files[f];
    if (prev && prev.size === st.size && prev.mtime === st.mtimeMs) {
      next[f] = prev;
      continue;
    }
    const base: FileEntry = { size: st.size, mtime: st.mtimeMs, relevant: false, tool };
    try {
      next[f] = tool === "claude" ? await scanClaude(f, root, base) : await scanCodex(f, root, base);
    } catch {
      next[f] = base;
    }
    read++;
  }
  fs.mkdirSync(path.dirname(indexFile), { recursive: true });
  fs.writeFileSync(indexFile, JSON.stringify({ version: 2, root, files: next }));
  lastScan = { at: new Date().toISOString(), ms: Date.now() - t0, files: claude.length + codex.length, read };
}

function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as T];
      } catch {
        return [];
      }
    });
}

export function readUsage(opts: { root: string; jobHistory: string; rescan?: boolean }) {
  const indexFile = path.join(opts.root, "cache", "usage-index.json");
  if (!scanning && (opts.rescan || !lastScan || Date.now() - Date.parse(lastScan.at) > 60_000)) {
    scanning = refresh(opts.root, indexFile)
      .catch((e) => console.error("usage scan failed:", (e as Error).message))
      .finally(() => {
        scanning = null;
      });
  }
  let index: Index | null = null;
  try {
    index = JSON.parse(fs.readFileSync(indexFile, "utf8")) as Index;
  } catch {
    index = null;
  }
  const sessions = Object.entries(index?.files ?? {})
    .filter(([, e]) => e.relevant)
    .map(([file, e]) => {
      const total = zero();
      for (const t of Object.values(e.models ?? {})) add(total, t);
      return { file: file.replace(os.homedir(), "~"), tool: e.tool, session: e.session, cwd: e.cwd?.replace(os.homedir(), "~"), attribution: e.attribution, first: e.first, last: e.last, models: e.models ?? {}, days: e.days ?? {}, total };
    })
    .sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  const totals: Record<string, Record<string, Tok>> = {};
  const byDay: Record<string, Tok> = {};
  for (const s of sessions) {
    const k = `${s.tool}:${s.attribution}`;
    totals[k] ??= {};
    for (const [m, t] of Object.entries(s.models)) add((totals[k][m] ??= zero()), t);
    if (s.attribution === "cwd" || s.tool === "claude") for (const [d, t] of Object.entries(s.days)) add((byDay[d] ??= zero()), t);
  }
  const ledger = readJsonl<{ time: string; provider: string; chars?: number; estCostUsd?: number | null; project?: string }>(path.join(opts.root, "cache", "usage-ledger.jsonl"));
  const paid = {
    calls: ledger.length,
    estCostUsd: Math.round(ledger.reduce((n, e) => n + (e.estCostUsd ?? 0), 0) * 10000) / 10000,
    unknownCostCalls: ledger.filter((e) => e.estCostUsd == null).length,
    entries: ledger.slice(-100).reverse(),
  };
  const jobs = readJsonl<{ id: string; project: string; kind: string; label: string; status: string; startedAt?: string; endedAt?: string; seconds: number | null }>(opts.jobHistory);
  const renders = jobs.filter((j) => j.kind === "render");
  return {
    scan: { scanning: !!scanning, last: lastScan },
    sessions: sessions.slice(0, 60),
    totals,
    byDay,
    paid,
    jobs: { count: jobs.length, renderSeconds: Math.round(renders.reduce((n, j) => n + (j.seconds ?? 0), 0)), recent: jobs.slice(-30).reverse() },
    notes: [
      "Claude/Codex tokens are read from local transcripts; no dollar cost is computed for them (plan billing is not per token here).",
      "'mentions' = a session started outside this folder whose transcript references it; its whole token count is shown, so it can include unrelated work.",
      "Paid API cost is the estimate logged at call time in cache/usage-ledger.jsonl.",
    ],
  };
}
