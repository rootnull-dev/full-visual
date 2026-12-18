import fs from "node:fs";
import path from "node:path";
import { phraseFrames, segmentPhrases } from "../../src/components/captions/segment";
import { projectCaptionPreset } from "../../src/components/captions/presets";
import type { ResolvedProject } from "../../src/storyboard/timeline";
import { contactSheet } from "./render";
import { projectDir, projectLanguage, whisperModel } from "./project";
import { c, ffprobe, PY, py, readJson, ROOT, run, writeJson } from "./util";

type Check = { name: string; status: "pass" | "warn" | "fail" | "info"; detail: string; data?: unknown };

function intervals(stderr: string, startKey: string, endKey: string) {
  const starts = [...stderr.matchAll(new RegExp(`${startKey}:\\s*([\\d.]+)`, "g"))].map((m) => parseFloat(m[1]));
  const ends = [...stderr.matchAll(new RegExp(`${endKey}:\\s*([\\d.]+)`, "g"))].map((m) => parseFloat(m[1]));
  return starts.map((s, i) => ({ start: s, end: ends[i] ?? null }));
}

/** WCAG relative luminance of #rgb/#rrggbb/rgb()/rgba() (alpha ignored). */
export function relLum(css: string): number {
  let r = 0, g = 0, b = 0;
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(css);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((x) => x + x).join("") : hex[1];
    [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  } else {
    const m = /rgba?\(([^)]+)\)/.exec(css);
    if (m) [r, g, b] = m[1].split(",").map((x) => parseFloat(x));
  }
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// letters, marks and digits of any script (so "café", "niño" and "कैसे" compare like English words)
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}%$']/gu, "");

/**
 * Automated QA on an actual rendered file. Produces review/qa-report.{json,md} and contact sheets.
 * Nothing here assigns subjective scores; it reports measurements and pass/warn/fail thresholds.
 */
export function runQa(id: string, video: string, opts: { sync?: boolean } = {}) {
  const dir = projectDir(id);
  const reviewDir = path.join(dir, "review");
  fs.mkdirSync(reviewDir, { recursive: true });
  const resolved = readJson<ResolvedProject>(path.join(ROOT, "public/_projects", id, "resolved.json"));
  const checks: Check[] = [];
  const add = (x: Check) => {
    checks.push(x);
    const col = x.status === "pass" ? c.green : x.status === "fail" ? c.red : x.status === "warn" ? c.yellow : c.dim;
    console.log(`  ${col(x.status.toUpperCase().padEnd(4))} ${x.name}: ${x.detail}`);
  };

  // 1. container / stream metadata
  const p = ffprobe(video);
  const expDur = resolved.durationInFrames / resolved.fps;
  const isDraft = p.video && p.video.width !== resolved.width;
  add({ name: "resolution", status: p.video?.width === resolved.width && p.video?.height === resolved.height ? "pass" : isDraft ? "warn" : "fail", detail: `${p.video?.width}x${p.video?.height} (expected ${resolved.width}x${resolved.height}${isDraft ? ", draft scale" : ""})` });
  add({ name: "frame rate", status: Math.abs((p.video?.fps ?? 0) - resolved.fps) < 0.01 ? "pass" : "fail", detail: `${p.video?.fps} fps (expected ${resolved.fps})` });
  const vDur = p.video?.frames && p.video.fps ? p.video.frames / p.video.fps : p.duration;
  const isScene = Math.abs(vDur - expDur) > 0.5 && vDur < expDur; // scene-limited preview render
  add({
    name: "duration",
    status: isScene ? "info" : Math.abs(vDur - expDur) <= 0.5 / resolved.fps && p.duration - vDur <= 0.05 ? "pass" : "fail",
    detail: `video ${vDur.toFixed(3)}s (${p.video?.frames ?? "?"} frames), container ${p.duration.toFixed(3)}s, timeline ${expDur.toFixed(3)}s${isScene ? " — partial render" : ""}`,
  });
  add({ name: "codecs", status: p.video?.codec === "h264" && p.video?.pixFmt === "yuv420p" && (!resolved.narration || p.audio?.codec === "aac") ? "pass" : "fail", detail: `video ${p.video?.codec}/${p.video?.pixFmt}, audio ${p.audio ? `${p.audio.codec} ${p.audio.sampleRate}Hz ${p.audio.channels}ch` : "none"}` });

  // 2. black / frozen / silent intervals
  const black = intervals(run("ffmpeg", ["-hide_banner", "-i", video, "-vf", "blackdetect=d=0.25:pix_th=0.04", "-an", "-f", "null", "-"], { quiet: true }).stderr, "black_start", "black_end");
  add({ name: "black frames", status: black.length ? "warn" : "pass", detail: black.length ? `${black.length} interval(s): ${black.map((b) => `${b.start}-${b.end}`).join(", ")}` : "none ≥0.25s", data: black });
  const frozen = intervals(run("ffmpeg", ["-hide_banner", "-i", video, "-vf", "freezedetect=n=0.0008:d=1.5", "-an", "-f", "null", "-"], { quiet: true }).stderr, "lavfi.freezedetect.freeze_start", "lavfi.freezedetect.freeze_end");
  add({ name: "frozen video", status: frozen.length ? "warn" : "pass", detail: frozen.length ? `${frozen.length} hold(s) ≥1.5s: ${frozen.map((b) => `${b.start}-${b.end}`).join(", ")} (check if intentional)` : "no holds ≥1.5s", data: frozen });
  if (p.audio) {
    const sil = intervals(run("ffmpeg", ["-hide_banner", "-i", video, "-af", "silencedetect=noise=-50dB:d=0.8", "-vn", "-f", "null", "-"], { quiet: true }).stderr, "silence_start", "silence_end");
    add({ name: "silence", status: sil.length > 1 ? "warn" : "pass", detail: sil.length ? `${sil.length} gap(s) ≥0.8s below -50dB: ${sil.map((b) => `${b.start}-${b.end}`).join(", ")}` : "none", data: sil });

    // 3. loudness / true peak / clipping
    const eb = run("ffmpeg", ["-hide_banner", "-nostats", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"], { quiet: true }).stderr;
    const summary = eb.slice(eb.lastIndexOf("Summary:"));
    const I = parseFloat(/I:\s*(-?[\d.]+) LUFS/.exec(summary)?.[1] ?? "NaN");
    const TP = parseFloat(/Peak:\s*(-?[\d.]+) dBFS/.exec(summary)?.[1] ?? "NaN");
    const LRA = parseFloat(/LRA:\s*(-?[\d.]+) LU/.exec(summary)?.[1] ?? "NaN");
    const targetI = resolved.quality?.loudnessLufs ?? -14;
    const targetTP = resolved.quality?.truePeakDb ?? -1;
    add({ name: "loudness", status: Math.abs(I - targetI) <= 1 ? "pass" : "warn", detail: `${I} LUFS integrated (target ${targetI} ±1), LRA ${LRA} LU` });
    add({ name: "true peak", status: TP <= targetTP + 0.5 ? "pass" : TP <= 0 ? "warn" : "fail", detail: `${TP} dBTP (target ≤ ${targetTP})` });
  } else {
    add({ name: "audio", status: resolved.narration ? "fail" : "info", detail: "no audio stream" });
  }

  // 4. narration sync.
  //  (a) placement: cross-correlate the source narration with the rendered mix (sample-accurate offset)
  //  (b) render vs source: whisper on BOTH files with the same model, so model timing bias cancels out
  //  (c) absolute: whisper(render) vs words.json — informational; whisper word starts are biased early
  //      after pauses, so this is reported with its signed mean rather than used as a gate.
  if (resolved.narration && opts.sync !== false && fs.existsSync(PY)) {
    const srcAudio = path.join(dir, "narration.wav");
    const off = JSON.parse(py("audio_offset.py", [srcAudio, video], { quiet: true }).stdout) as { lagMs: number; corr: number };
    const frameMs = 1000 / resolved.fps;
    add({ name: "narration placement", status: Math.abs(off.lagMs) <= frameMs && off.corr >= 0.5 ? "pass" : off.corr < 0.5 ? "warn" : "fail", detail: `narration offset in render ${off.lagMs} ms (≤ ${frameMs.toFixed(0)} ms = 1 frame), envelope correlation ${off.corr}`, data: off });

    const tj = path.join(reviewDir, "sync-transcript.json");
    const lang = projectLanguage(id);
    const wm = whisperModel("base", lang);
    py("transcribe.py", [video, tj, "--model", wm, "--language", lang], { quiet: true });
    const srcTj = path.join(reviewDir, "sync-source-transcript.json");
    if (!fs.existsSync(srcTj) || fs.statSync(srcTj).mtimeMs < fs.statSync(srcAudio).mtimeMs) py("transcribe.py", [srcAudio, srcTj, "--model", wm, "--language", lang], { quiet: true });
    const heard = readJson<{ words: Array<{ text: string; start: number }> }>(tj).words;
    const heardSrc = readJson<{ words: Array<{ text: string; start: number }> }>(srcTj).words;
    const match = (exp: Array<{ text: string; start: number }>, got: Array<{ text: string; start: number }>) => {
      const deltas: number[] = [];
      let j = 0;
      for (const w of exp) {
        const n = norm(w.text);
        for (let k = j; k < Math.min(got.length, j + 8); k++) {
          if (norm(got[k].text) === n && Math.abs(got[k].start - w.start) < 1.2) {
            deltas.push(got[k].start - w.start);
            j = k + 1;
            break;
          }
        }
      }
      // whisper timestamps are 20 ms-quantised; round to whole ms so a delta of exactly 120 ms isn't 0.120000000000001 s
      const abs = deltas.map((d) => Math.round(Math.abs(d) * 1000) / 1000).sort((a, b) => a - b);
      return {
        n: deltas.length,
        med: abs[Math.floor(abs.length / 2)] ?? NaN,
        p95: abs[Math.min(abs.length - 1, Math.ceil(abs.length * 0.95) - 1)] ?? NaN,
        mean: deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length),
      };
    };
    const rel = match(heardSrc, heard);
    const relCov = rel.n / Math.max(1, heardSrc.length);
    add({
      name: "narration sync (render vs source)",
      status: relCov < 0.8 ? "warn" : rel.med <= 0.04 && rel.p95 <= 0.12 ? "pass" : "fail",
      detail: `${rel.n}/${heardSrc.length} words matched; |Δ| median ${(rel.med * 1000).toFixed(0)}ms, p95 ${(rel.p95 * 1000).toFixed(0)}ms`,
    });
    const absM = match(resolved.words.map((w) => ({ text: w.word, start: w.start })), heard);
    add({
      name: "word timing vs words.json",
      status: "info",
      detail: `${absM.n}/${resolved.words.length} words; |Δ| median ${(absM.med * 1000).toFixed(0)}ms, p95 ${(absM.p95 * 1000).toFixed(0)}ms, signed mean ${(absM.mean * 1000).toFixed(0)}ms (whisper base.en places starts early after pauses)`,
    });
  }

  // 5. frame analysis: caption contrast + flat frames
  const preset = projectCaptionPreset(resolved.captions, resolved.brandProfile as Parameters<typeof projectCaptionPreset>[1]);
  const phrases = resolved.words.length ? segmentPhrases(resolved.words, { ...preset.segment, breaksBefore: resolved.captions.breaksBefore }) : [];
  // caption baselines are in 1920-high design px; the band must be in the analysed video's pixels (draft = half size)
  const scaleY = (p.video?.height ?? resolved.height) / 1920;
  const captionChecks = phrases.map((ph) => {
    const scene = resolved.scenes.find((s) => (ph.end * resolved.fps) >= s.startFrame && (ph.end * resolved.fps) < s.endFrame);
    const base = (scene?.captions.baselineY ?? preset.baselineY) * scaleY;
    // sample a frame where the phrase is fully on screen and not yet dimming: after the last word's
    // enter (+ box draw) and before the exit; if speech is too fast for a stable window, take the
    // last frame before the exit starts. Uses the renderer's own timing function.
    const i = phrases.indexOf(ph);
    const f = phraseFrames(phrases, i, resolved.fps, preset.timing, resolved.words);
    const frame = Math.min(f.settledF, f.exitStartF - 1);
    const t = Math.max(f.startF, frame) / resolved.fps;
    const colors = scene?.captions.tone === "light" && preset.lightColors ? { ...preset.colors, ...preset.lightColors } : preset.colors;
    return { t: Math.max(0, t), activeLum: relLum(colors.active), contextLum: relLum(colors.context), band: [base - 80 * scaleY, base + 120 * scaleY], text: ph.wordIds.map((i) => resolved.words.find((w) => w.id === i)?.text).join(" ") };
  });
  const sampleTimes = Array.from({ length: Math.floor(p.duration / 0.5) }, (_, i) => i * 0.5 + 0.25);
  const specPath = path.join(reviewDir, ".frame-qa-spec.json");
  writeJson(specPath, { width: p.video?.width ?? resolved.width, height: p.video?.height ?? resolved.height, fps: resolved.fps, captionChecks, sampleTimes });
  const fqPath = path.join(reviewDir, "frame-qa.json");
  py("frame_qa.py", [video, specPath, fqPath], { quiet: true });
  const fq = readJson<{ captionChecks: Array<{ t: number; text: string; contrast: number; contextContrast?: number | null }>; flatFrames: Array<{ t: number }>; edgeClipping: Array<{ t: number; text: string }> }>(fqPath);
  if (fq.captionChecks.length) {
    const minActive = resolved.quality?.minCaptionContrast ?? 4.5;
    const minContext = 3; // WCAG 2.x AA for large text (captions are ≥ 24 px)
    const worst = [...fq.captionChecks].sort((a, b) => a.contrast - b.contrast)[0];
    const low = fq.captionChecks.filter((x) => x.contrast < minActive);
    add({ name: "caption contrast (active word)", status: low.length ? "fail" : "pass", detail: `min ${worst.contrast}:1 at ${worst.t.toFixed(2)}s ("${worst.text}"), ${low.length}/${fq.captionChecks.length} phrases below ${minActive}:1` });
    const ctx = fq.captionChecks.filter((x) => x.contextContrast !== null && x.contextContrast !== undefined);
    if (ctx.length) {
      const worstCtx = [...ctx].sort((a, b) => (a.contextContrast ?? 99) - (b.contextContrast ?? 99))[0];
      const lowCtx = ctx.filter((x) => (x.contextContrast ?? 99) < minContext);
      add({ name: "caption contrast (context words)", status: lowCtx.length ? "warn" : "pass", detail: `min ${worstCtx.contextContrast}:1 at ${worstCtx.t.toFixed(2)}s ("${worstCtx.text}"), ${lowCtx.length}/${ctx.length} phrases below ${minContext}:1 (WCAG AA large text)` });
    }
    add({ name: "caption edge clipping", status: fq.edgeClipping.length ? "fail" : "pass", detail: fq.edgeClipping.length ? fq.edgeClipping.map((x) => `${x.t}s "${x.text}"`).join("; ") : "no caption band content touches frame edges" });
  }
  add({ name: "empty frames", status: fq.flatFrames.length ? "warn" : "pass", detail: fq.flatFrames.length ? `${fq.flatFrames.length} near-uniform samples at ${fq.flatFrames.map((x) => x.t).join(", ")}s` : `0 of ${sampleTimes.length} samples (every 0.5s) are near-uniform` });

  // 6. contact sheets
  const sceneTimes: number[] = [];
  const sceneLabels: string[] = [];
  for (const s of resolved.scenes) {
    const a = s.startFrame / resolved.fps;
    const b = s.endFrame / resolved.fps;
    for (const [t, l] of [
      [a + Math.min(0.35, (b - a) * 0.15), "in"],
      [(a + b) / 2, "mid"],
      [b - 0.1, "out"],
    ] as const) {
      sceneTimes.push(t);
      sceneLabels.push(`${s.index + 1} ${s.id} ${l} ${t.toFixed(2)}s`);
    }
  }
  const scenesSheet = contactSheet(video, sceneTimes, path.join(reviewDir, "contact-scenes.jpg"), { cols: 6, width: 300, labels: sceneLabels });
  const everyT = Array.from({ length: Math.ceil(p.duration) }, (_, i) => i + 0.5).filter((t) => t < p.duration);
  const fullSheet = contactSheet(video, everyT, path.join(reviewDir, "contact-sheet.jpg"), { cols: 8, width: 220 });
  add({ name: "contact sheets", status: "info", detail: `${path.relative(ROOT, scenesSheet)}, ${path.relative(ROOT, fullSheet)} — inspect visually` });

  const fails = checks.filter((x) => x.status === "fail").length;
  const warns = checks.filter((x) => x.status === "warn").length;
  const report = { project: id, video: path.relative(ROOT, video), checkedAt: new Date().toISOString(), summary: { fails, warns }, checks };
  writeJson(path.join(reviewDir, "qa-report.json"), report);
  const md = [
    `# QA report — ${id}`,
    "",
    `Video: \`${report.video}\` · checked ${report.checkedAt}`,
    "",
    `**${fails} fail · ${warns} warn**`,
    "",
    "| Check | Status | Detail |",
    "|---|---|---|",
    ...checks.map((x) => `| ${x.name} | ${x.status} | ${x.detail.replace(/\|/g, "/")} |`),
    "",
    "Automated checks only. Visual quality (composition, motion, storytelling) must be reviewed by looking at the contact sheets and the moving video; see review/rubric.md (if written) and references/DIRECTION.md.",
  ].join("\n");
  fs.writeFileSync(path.join(reviewDir, "qa-report.md"), md + "\n");
  console.log(fails ? c.red(`✖ QA: ${fails} fail, ${warns} warn`) : c.green(`✔ QA: 0 fail, ${warns} warn`));
  return report;
}
