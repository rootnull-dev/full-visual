/**
 * Workspace state shared by the CLI (`fv status`, `fv requests`, `fv approvals`) and the workspace server.
 * Lives in projects/<id>/.fv/:
 *   approvals.json   stage approvals (script, voice, storyboard, preview) with the content hash they approved
 *   scenes.json      per-scene approvals (approved scenes are locked against edits/regeneration)
 *   status.json      live production status (what the agent / a job is doing, progress)
 *   requests.json    change requests queued from the workspace for the agent (Claude Code / Codex)
 * An approval is only "approved" while the hash of what it covers is unchanged; any edit makes it "stale".
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { PROJECTS_DIR, readJson, writeJson } from "./util";

export const APPROVAL_KINDS = ["script", "voice", "storyboard", "preview"] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];
export type ApprovalRecord = { at: string; hash: string };
export type ApprovalState = { state: "approved" | "stale" | "none"; at?: string };

export type Status = {
  stage?: string;
  scene?: string;
  step: string;
  progress?: { done: number; total: number };
  actor: string;
  updatedAt: string;
  done?: boolean;
};

export type ChangeRequest = { id: string; scene?: string; text: string; createdAt: string; status: "open" | "done"; resolvedAt?: string; note?: string };

export const PIPELINE = ["idea", "research", "script", "voice", "storyboard", "build", "review", "final"] as const;
export type PipelineStage = (typeof PIPELINE)[number];

const dirOf = (id: string) => path.join(PROJECTS_DIR, id);
const fvDir = (id: string) => path.join(dirOf(id), ".fv");
const fvFile = (id: string, name: string) => path.join(fvDir(id), name);
const readOr = <T>(file: string, fallback: T): T => {
  try {
    return fs.existsSync(file) ? readJson<T>(file) : fallback;
  } catch {
    return fallback;
  }
};

function hashFiles(id: string, rel: string[]): string {
  const h = createHash("sha256");
  for (const r of rel) {
    const f = path.join(dirOf(id), r);
    h.update(r + "\0");
    h.update(fs.existsSync(f) ? fs.readFileSync(f) : Buffer.from("<missing>"));
  }
  return h.digest("hex").slice(0, 16);
}

/** What each approval covers. */
export function approvalHash(id: string, kind: ApprovalKind): string {
  switch (kind) {
    case "script":
      return hashFiles(id, ["script.md"]);
    case "voice":
      return hashFiles(id, ["narration.wav", "words.json"]);
    case "storyboard":
      return hashFiles(id, ["storyboard.json"]);
    case "preview":
      return hashFiles(id, ["storyboard.json", "scenes/index.tsx", "words.json"]);
  }
}

export function getApprovals(id: string): Record<ApprovalKind, ApprovalState> {
  const rec = readOr<Partial<Record<ApprovalKind, ApprovalRecord>>>(fvFile(id, "approvals.json"), {});
  const out = {} as Record<ApprovalKind, ApprovalState>;
  for (const k of APPROVAL_KINDS) {
    const r = rec[k];
    out[k] = !r ? { state: "none" } : r.hash === approvalHash(id, k) ? { state: "approved", at: r.at } : { state: "stale", at: r.at };
  }
  return out;
}

export function setApproval(id: string, kind: ApprovalKind, approved: boolean) {
  const f = fvFile(id, "approvals.json");
  const rec = readOr<Partial<Record<ApprovalKind, ApprovalRecord>>>(f, {});
  if (approved) rec[kind] = { at: new Date().toISOString(), hash: approvalHash(id, kind) };
  else delete rec[kind];
  writeJson(f, rec);
}

/** Hash of one scene's storyboard entry (what a scene approval locks). */
export function sceneHash(scene: unknown): string {
  return createHash("sha256").update(JSON.stringify(scene)).digest("hex").slice(0, 16);
}

export function getSceneApprovals(id: string): Record<string, ApprovalRecord> {
  return readOr<Record<string, ApprovalRecord>>(fvFile(id, "scenes.json"), {});
}

export function setSceneApproval(id: string, sceneId: string, scene: unknown | null) {
  const f = fvFile(id, "scenes.json");
  const rec = getSceneApprovals(id);
  if (scene) rec[sceneId] = { at: new Date().toISOString(), hash: sceneHash(scene) };
  else delete rec[sceneId];
  writeJson(f, rec);
}

export function getStatus(id: string): Status | null {
  return readOr<Status | null>(fvFile(id, "status.json"), null);
}

export function setStatus(id: string, s: Omit<Status, "updatedAt" | "actor"> & { actor?: string }) {
  if (!fs.existsSync(dirOf(id))) return;
  const status: Status = { actor: "agent", ...s, updatedAt: new Date().toISOString() };
  writeJson(fvFile(id, "status.json"), status);
  fs.mkdirSync(fvDir(id), { recursive: true });
  fs.appendFileSync(fvFile(id, "status-log.jsonl"), JSON.stringify(status) + "\n");
}

export function getRequests(id: string): ChangeRequest[] {
  return readOr<ChangeRequest[]>(fvFile(id, "requests.json"), []);
}

export function addRequest(id: string, text: string, scene?: string): ChangeRequest {
  const list = getRequests(id);
  const r: ChangeRequest = { id: `r${Date.now().toString(36)}`, scene, text, createdAt: new Date().toISOString(), status: "open" };
  list.push(r);
  writeJson(fvFile(id, "requests.json"), list);
  return r;
}

export function resolveRequest(id: string, reqId: string, note?: string, status: "open" | "done" = "done") {
  const list = getRequests(id);
  const r = list.find((x) => x.id === reqId);
  if (!r) throw new Error(`request ${reqId} not found`);
  r.status = status;
  r.resolvedAt = status === "done" ? new Date().toISOString() : undefined;
  if (note !== undefined) r.note = note;
  writeJson(fvFile(id, "requests.json"), list);
  return r;
}

const read = (id: string, rel: string) => {
  const f = path.join(dirOf(id), rel);
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
};
const mtime = (id: string, rel: string) => {
  const f = path.join(dirOf(id), rel);
  return fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0;
};

export type StageInfo = { stage: PipelineStage; done: boolean; approval?: ApprovalState; note?: string };

/** Derive each pipeline stage's state from the project files (nothing is stored separately). */
export function pipelineState(id: string): { stages: StageInfo[]; current: PipelineStage } {
  const ap = getApprovals(id);
  const brief = read(id, "brief.md");
  const ideaDone = /\*\*Topic:\*\*\s*\S/.test(brief) || (brief.length > 0 && !brief.includes("__TITLE__") && !/\*\*Topic:\*\*\s*$/m.test(brief));
  let researchDone = false;
  try {
    const src = JSON.parse(read(id, "sources.json") || "{}") as { sources?: Array<{ url?: string }> };
    researchDone = !!src.sources?.some((s) => s.url) && /\|\s*1\s*\|\s*\S/.test(read(id, "research.md"));
  } catch {
    researchDone = false;
  }
  const scriptText = read(id, "script.md").replace(/<!--[\s\S]*?-->/g, "").replace(/^#.*$/gm, "").trim();
  const scriptDone = scriptText.length > 0 && scriptText !== "First narration paragraph.";
  const voiceDone = fs.existsSync(path.join(dirOf(id), "narration.wav")) && fs.existsSync(path.join(dirOf(id), "words.json"));
  let sbScenes = 0;
  let sbEvents = 0;
  try {
    const sb = JSON.parse(read(id, "storyboard.json")) as { scenes?: Array<{ events?: unknown[] }> };
    sbScenes = sb.scenes?.length ?? 0;
    sbEvents = sb.scenes?.reduce((n, s) => n + (s.events?.length ?? 0), 0) ?? 0;
  } catch {
    /* invalid JSON = not done */
  }
  const storyboardDone = voiceDone && sbScenes > 0 && sbEvents > 0;
  const sceneCode = read(id, "scenes/index.tsx");
  const buildDone = storyboardDone && /export const scenes[^=]*=\s*\{[^}]*\w/.test(sceneCode);
  const finalFile = `out/${id}-final.mp4`;
  let qaOk = false;
  try {
    const qa = JSON.parse(read(id, "review/qa-report.json") || "{}") as { summary?: { fails: number }; video?: string };
    qaOk = qa.summary?.fails === 0 && (qa.video ?? "").endsWith(`${id}-final.mp4`);
  } catch {
    qaOk = false;
  }
  const finalFresh = mtime(id, finalFile) > Math.max(mtime(id, "storyboard.json"), mtime(id, "scenes/index.tsx"), mtime(id, "words.json"));
  const stages: StageInfo[] = [
    { stage: "idea", done: ideaDone },
    { stage: "research", done: researchDone },
    { stage: "script", done: scriptDone, approval: ap.script },
    { stage: "voice", done: voiceDone, approval: ap.voice },
    { stage: "storyboard", done: storyboardDone, approval: ap.storyboard },
    { stage: "build", done: buildDone },
    { stage: "review", done: ap.preview.state === "approved", approval: ap.preview },
    { stage: "final", done: fs.existsSync(path.join(dirOf(id), finalFile)) && qaOk && finalFresh, note: !finalFresh && fs.existsSync(path.join(dirOf(id), finalFile)) ? "final render is older than the latest edits" : undefined },
  ];
  const current = stages.find((s) => !s.done)?.stage ?? "final";
  return { stages, current };
}
