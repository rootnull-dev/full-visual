/**
 * Production board ("OS" view) — one read-only snapshot of a reel's whole pipeline, built from the real project files
 * and the live status log. Twelve stations, from brief to post; each reports done / active / waiting / next / todo,
 * a one-line summary and the artefacts it produced (hooks with scores, script, narration, scenes, stills, render, QA,
 * caption, cover). Nothing here writes files; the workspace server pushes `files` / `status` / `stills` events and the
 * board refetches.
 */
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_DIR } from "../lib/util";
import { extractNarration } from "../lib/script";
import { getApprovals, getStatus, pipelineState, type Status } from "../lib/workspace-state";

export const STATIONS = [
  { id: "brief", label: "Brief", hint: "topic · audience · CTA" },
  { id: "viral", label: "Viral refs", hint: "what already works" },
  { id: "research", label: "Research", hint: "sourced claims" },
  { id: "hooks", label: "Hooks", hint: "scored openings" },
  { id: "script", label: "Script", hint: "your approval" },
  { id: "voice", label: "Voice", hint: "narration + alignment" },
  { id: "storyboard", label: "Storyboard", hint: "scenes · events · sound" },
  { id: "scenes", label: "Scenes", hint: "animation code" },
  { id: "stills", label: "Stills", hint: "frame review" },
  { id: "render", label: "Render", hint: "final MP4" },
  { id: "qa", label: "QA", hint: "measured checks" },
  { id: "post", label: "Post", hint: "caption · cover" },
] as const;
export type StationId = (typeof STATIONS)[number]["id"];
export type StationState = "done" | "active" | "waiting" | "next" | "todo" | "skipped";

type Station = { id: StationId; label: string; hint: string; state: StationState; summary: string; at?: string; data: Record<string, unknown> };
type Activity = Status & { station: StationId | null };

const read = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
const json = <T>(f: string, fb: T): T => {
  try {
    return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as T) : fb;
  } catch {
    return fb;
  }
};
const mtimeIso = (f: string) => (fs.existsSync(f) ? fs.statSync(f).mtime.toISOString() : undefined);
const fileUrl = (id: string, rel: string, f: string) => `/files/${id}/${rel}?v=${Math.round(fs.statSync(f).mtimeMs)}`;

/** Which station a status line belongs to (agent `fv status` calls, render/voice/align/stills actors). */
export function stationOf(s: Pick<Status, "stage" | "step" | "actor"> | null | undefined): StationId | null {
  if (!s) return null;
  const step = (s.step ?? "").toLowerCase();
  const actor = s.actor ?? "";
  if (actor === "render") return /qa/.test(step) ? "qa" : "render";
  if (actor === "voice" || actor === "align") return "voice";
  if (actor === "stills") return "stills";
  if (actor === "keyframes" || actor === "blender") return "scenes";
  if (/viral/.test(step)) return "viral";
  if (/hook/.test(step)) return "hooks";
  if (/caption|post\b|cover|srt|hashtag/.test(step)) return "post";
  if (/still/.test(step)) return "stills";
  if (/\bqa\b/.test(step)) return "qa";
  if (/sound|sfx|music|storyboard/.test(step)) return "storyboard";
  switch (s.stage) {
    case "idea":
      return "brief";
    case "research":
      return "research";
    case "script":
      return "script";
    case "voice":
      return "voice";
    case "storyboard":
      return "storyboard";
    case "build":
      return "scenes";
    case "review":
      return "qa";
    case "final":
      return "render";
  }
  return null;
}

/** references.md as a table: a markdown table, or `## rN — title · 296K views · …` sections with a URL line. */
function mdTable(md: string): { head: string[]; rows: string[][] } {
  const lines = md.split(/\r?\n/).filter((l) => /^\s*\|/.test(l));
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  if (!lines.length) {
    const rows: string[][] = [];
    for (const sec of md.split(/^##\s+/m).slice(1)) {
      const [h, ...body] = sec.split(/\r?\n/);
      const m = /^(r\d+)\s*[—-]\s*(.+)$/.exec(h.trim());
      if (!m) continue;
      const parts = m[2].split(" · ").map((x) => x.trim());
      const views = parts.find((x) => /^[\d.,]+\s*[KMB]?\s*views?$/i.test(x)) ?? (/views unknown/i.test(m[2]) ? "unknown" : "");
      const title = parts.filter((x) => x !== views && !/^\d+(\.\d+)?\s*s$|w\/s$/.test(x)).join(" · ").replace(/,?\s*views unknown/i, "").trim();
      const url = /https?:\/\/\S+/.exec(body.join(" "))?.[0] ?? "";
      rows.push([m[1], title, views.replace(/\s*views?/i, ""), url]);
    }
    return rows.length ? { head: ["#", "Reference", "Views", "Link"], rows } : { head: [], rows: [] };
  }
  const head = cells(lines[0]);
  const rows = lines.slice(1).filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).map(cells);
  return { head, rows };
}

function briefFields(md: string) {
  const out: Record<string, string> = {};
  for (const m of md.matchAll(/^-\s+\*\*([^*:]+):\*\*\s*(.+)$/gm)) out[m[1].trim()] = m[2].trim();
  const title = /^#\s+(.+)$/m.exec(md)?.[1] ?? "";
  return { title, fields: out };
}

export function boardState(id: string, d: string) {
  const status = getStatus(id);
  const pipe = pipelineState(id);
  const pdone = Object.fromEntries(pipe.stages.map((s) => [s.stage, s.done])) as Record<string, boolean>;
  const ap = getApprovals(id);
  const sb = json<{ title?: string; scenes?: Array<{ id: string; component: string; intent?: string; events?: unknown[] }>; sfx?: unknown[]; music?: { src: string } | null; captions?: { preset?: string } }>(path.join(d, "storyboard.json"), {});
  const resolved = json<{ fps?: number; durationInFrames?: number; scenes?: Array<{ id: string; startFrame: number; endFrame: number; component: string; intent?: string }> } | null>(path.join(PUBLIC_DIR, "_projects", id, "resolved.json"), null);

  // 1 brief
  const brief = briefFields(read(path.join(d, "brief.md")));
  // 2 viral refs
  const refs = mdTable(read(path.join(d, "references.md")));
  // 3 research
  const sources = json<{ sources?: Array<{ id: string; title?: string; url?: string; publisher?: string }> }>(path.join(d, "sources.json"), {}).sources ?? [];
  const claims = read(path.join(d, "research.md")).split(/\r?\n/).filter((l) => /^\|\s*\d+\s*\|/.test(l)).length;
  // 4 hooks
  const hooksF = json<{ hooks?: Array<{ id: string; text: string; score?: number; notes?: string }>; selected?: string; reason?: string; scorer?: string }>(path.join(d, "hooks.json"), {});
  const hooks = (hooksF.hooks ?? []).filter((h) => h.text && !/^Hook option/i.test(h.text));
  // 5 script
  const scriptMd = read(path.join(d, "script.md"));
  const narration = extractNarration(scriptMd).trim();
  const scriptWords = narration && narration !== "First narration paragraph." ? narration.split(/\s+/).length : 0;
  // 6 voice
  const man = json<{ stages?: Record<string, { meta?: { provider?: string; voice?: string; speed?: number }; stats?: { words?: number; interpolated?: number; meanWhisperDrift?: number }; at?: string }> }>(path.join(d, "manifest.json"), {});
  const wav = path.join(d, "narration.wav");
  const words = json<{ duration?: number; words?: unknown[]; stats?: { words?: number; interpolated?: number } }>(path.join(d, "words.json"), {});
  // 8 scenes
  const sceneCode = read(path.join(d, "scenes", "index.tsx"));
  const components = /export const scenes[^=]*=\s*\{([^}]*)\}/.exec(sceneCode)?.[1].split(",").map((s) => s.trim().split(":")[0].trim()).filter(Boolean) ?? [];
  // 9 stills
  const stillsDir = path.join(d, "review", "stills");
  const stills = fs.existsSync(stillsDir)
    ? fs
        .readdirSync(stillsDir)
        .filter((f) => /^f\d+\.png$/.test(f))
        .sort()
        .map((f) => ({ frame: Number(f.slice(1, -4)), url: fileUrl(id, `review/stills/${f}`, path.join(stillsDir, f)) }))
    : [];
  const sheet = path.join(stillsDir, "sheet.jpg");
  // `fv stills` reports 0/N up front only; count the frames written since it started for a live progress bar
  if (status && !status.done && status.actor === "stills" && status.progress && fs.existsSync(stillsDir)) {
    const since = Date.parse(status.updatedAt) - 1000;
    const n = fs.readdirSync(stillsDir).filter((f) => /^f\d+\.png$/.test(f) && fs.statSync(path.join(stillsDir, f)).mtimeMs >= since).length;
    status.progress = { ...status.progress, done: Math.min(n, status.progress.total) };
  }
  // 10 render
  const finalF = path.join(d, "out", `${id}-final.mp4`);
  const draftF = path.join(d, "out", `${id}-draft.mp4`);
  const video = fs.existsSync(finalF) ? finalF : fs.existsSync(draftF) ? draftF : null;
  const rendering = status && !status.done && status.actor === "render" ? status : null;
  // 11 qa
  const qa = json<{ summary?: { fails: number; warns: number }; checks?: Array<{ name: string; status: string; detail: string }>; video?: string; checkedAt?: string } | null>(path.join(d, "review", "qa-report.json"), null);
  // 12 post
  const post = read(path.join(d, "post.md")).replace(/^#{1,6}\s.*$/gm, "").trim(); // headings only; "#tag" lines stay
  const postLines = post.split(/\r?\n/);
  const hashtags = postLines.filter((l) => /^#\w/.test(l.trim())).join(" ");
  const caption = postLines.filter((l) => !/^#\w/.test(l.trim())).join("\n").trim();
  const coverDir = path.join(d, "out", "cover");
  const cover = fs.existsSync(coverDir) ? fs.readdirSync(coverDir).find((f) => /\.(png|jpe?g)$/i.test(f)) : undefined;
  const srt = path.join(d, "out", `${id}.srt`);

  const done: Record<StationId, boolean> = {
    brief: pdone.idea,
    viral: refs.rows.length > 0,
    research: pdone.research,
    hooks: hooks.length > 0 && !!hooksF.selected,
    // approved in the workspace, or approved in chat and already voiced (fv voice runs only after approval)
    script: pdone.script && (ap.script.state === "approved" || !!pdone.voice),
    voice: pdone.voice,
    storyboard: pdone.storyboard,
    scenes: pdone.build,
    stills: fs.existsSync(sheet),
    render: fs.existsSync(finalF) || fs.existsSync(path.join(d, "out", "render-final.json")),
    qa: !!qa && qa.summary?.fails === 0 && (qa.video ?? "").endsWith(`${id}-final.mp4`),
    post: caption.length > 20,
  };
  // an unfinished status untouched for 2 h is an abandoned session, not live work
  const fresh = !!status && Date.now() - Date.parse(status.updatedAt) < 2 * 3600e3;
  const live = status && !status.done && fresh ? stationOf(status) : null;

  const S: Record<StationId, Omit<Station, "id" | "label" | "hint" | "state">> = {
    brief: { summary: brief.fields.Audience ? `${brief.fields.Format ?? ""}`.trim() || "brief written" : "no brief yet", at: mtimeIso(path.join(d, "brief.md")), data: { title: brief.title, fields: brief.fields } },
    viral: { summary: refs.rows.length ? `${refs.rows.length} reference${refs.rows.length === 1 ? "" : "s"}` : "not collected", at: mtimeIso(path.join(d, "references.md")), data: refs },
    research: { summary: sources.length ? `${sources.length} sources · ${claims} claims` : "no sources yet", at: mtimeIso(path.join(d, "research.md")), data: { sources: sources.map((s) => ({ id: s.id, title: s.title, url: s.url, publisher: s.publisher })), claims } },
    hooks: { summary: hooks.length ? `${hooks.length} hooks · best ${Math.max(...hooks.map((h) => h.score ?? 0)).toFixed(0)}` : "none yet", at: mtimeIso(path.join(d, "hooks.json")), data: { hooks, selected: hooksF.selected, reason: hooksF.reason, scorer: hooksF.scorer } },
    script: { summary: scriptWords ? `${scriptWords} words · ${ap.script.state === "approved" ? "approved" : pdone.voice ? "voiced" : ap.script.state === "stale" ? "changed since approval" : "needs your approval"}` : "not written", at: mtimeIso(path.join(d, "script.md")), data: { narration, words: scriptWords, approval: ap.script } },
    voice: {
      summary: fs.existsSync(wav) ? `${(words.duration ?? 0).toFixed(1)} s · ${man.stages?.voice?.meta?.voice ?? man.stages?.voice?.meta?.provider ?? "voice"}` : "not generated",
      at: mtimeIso(wav),
      data: { audioUrl: fs.existsSync(wav) ? fileUrl(id, "narration.wav", wav) : null, duration: words.duration ?? null, voice: man.stages?.voice?.meta ?? null, align: man.stages?.align?.stats ?? words.stats ?? null },
    },
    storyboard: {
      summary: sb.scenes?.length ? `${sb.scenes.length} scenes · ${sb.sfx?.length ?? 0} sounds${sb.music ? " · music" : ""}` : "not planned",
      at: mtimeIso(path.join(d, "storyboard.json")),
      data: {
        scenes: (sb.scenes ?? []).map((s) => {
          const r = resolved?.scenes?.find((x) => x.id === s.id);
          return { id: s.id, component: s.component, intent: s.intent, events: s.events?.length ?? 0, start: r ? r.startFrame / (resolved?.fps ?? 30) : null, end: r ? r.endFrame / (resolved?.fps ?? 30) : null };
        }),
        duration: resolved?.durationInFrames ? resolved.durationInFrames / (resolved.fps ?? 30) : null,
        sfx: sb.sfx?.length ?? 0,
        music: sb.music?.src ?? null,
        captions: sb.captions?.preset ?? null,
      },
    },
    scenes: { summary: components.length ? `${components.length} components` : "no scene code", at: mtimeIso(path.join(d, "scenes", "index.tsx")), data: { components } },
    stills: { summary: stills.length ? `${stills.length} frames` : "none rendered", at: mtimeIso(sheet), data: { stills, sheet: fs.existsSync(sheet) ? fileUrl(id, "review/stills/sheet.jpg", sheet) : null } },
    render: {
      summary: rendering?.progress ? `${Math.round((100 * rendering.progress.done) / Math.max(1, rendering.progress.total))}% · ${rendering.step}` : video ? `${path.basename(video)} · ${(fs.statSync(video).size / 1e6).toFixed(1)} MB` : fs.existsSync(path.join(d, "out", "render-final.json")) ? "final rendered · MP4 moved out of out/" : "not rendered",
      at: video ? mtimeIso(video) : undefined,
      data: { video: video ? fileUrl(id, `out/${path.basename(video)}`, video) : null, file: video ? path.basename(video) : null, progress: rendering?.progress ?? null },
    },
    qa: { summary: qa?.summary ? `${qa.summary.fails} fail · ${qa.summary.warns} warn` : "not run", at: qa?.checkedAt, data: { summary: qa?.summary ?? null, checks: qa?.checks ?? [] } },
    post: {
      summary: caption ? `${caption.length} chars${cover ? " · cover" : ""}` : "not written",
      at: mtimeIso(path.join(d, "post.md")),
      data: { caption, hashtags, cover: cover ? fileUrl(id, `out/cover/${cover}`, path.join(coverDir, cover)) : null, srt: fs.existsSync(srt) ? fileUrl(id, `out/${id}.srt`, srt) : null },
    },
  };

  // a station left undone while a later one is done was skipped (e.g. the user wrote the script, so no hooks)
  const lastDone = STATIONS.reduce((n, s, i) => (done[s.id] ? i : n), -1);
  const firstTodo = STATIONS.find((s, i) => !done[s.id] && s.id !== live && i > lastDone)?.id;
  const stations: Station[] = STATIONS.map((s, i) => {
    let state: StationState = done[s.id] ? "done" : i < lastDone ? "skipped" : "todo";
    if (s.id === live) state = "active";
    else if (s.id === "script" && !done.script && scriptWords > 0 && !live) state = "waiting";
    else if (!done[s.id] && s.id === firstTodo && !live) state = "next";
    return { ...s, state, ...S[s.id] };
  });

  // activity feed (newest first) from the status log
  const logF = path.join(d, ".fv", "status-log.jsonl");
  const lines = read(logF).trim().split(/\r?\n/).filter(Boolean);
  const activity: Activity[] = [];
  for (const l of lines.slice(-120).reverse()) {
    try {
      const s = JSON.parse(l) as Status;
      // collapse render progress spam: keep the newest progress line per step run
      const prev = activity[activity.length - 1];
      if (prev && s.progress && prev.progress && prev.step === s.step) continue;
      activity.push({ ...s, station: stationOf(s) });
    } catch {
      /* skip */
    }
  }
  const firstAt = lines.length ? (JSON.parse(lines[0]) as Status).updatedAt : undefined;

  return {
    id,
    title: sb.title ?? brief.title ?? id,
    status,
    live,
    startedAt: firstAt,
    doneCount: stations.filter((s) => s.state === "done").length,
    stations,
    activity: activity.slice(0, 60),
  };
}
export type BoardState = ReturnType<typeof boardState>;
