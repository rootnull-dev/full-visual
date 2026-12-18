#!/usr/bin/env tsx
/**
 * fv — Full Visual Studio command line.
 *
 *   npm run fv -- <command> [args]
 *
 * Local (free): doctor, new, voice (kokoro|macos-say|import), align, validate, stage, render,
 *               stills, qa, sfx, audio, analyze-reference, srt, deliver (copy finished reel to Google Drive)
 * Paid (opt-in with --allow-paid): voice --provider elevenlabs|openai|fish-audio
 */
import fs from "node:fs";
import path from "node:path";
import { synthesize, TTS_PROVIDERS } from "../src/providers/tts";
import { segmentPhrases } from "../src/components/captions/segment";
import { projectCaptionPreset } from "../src/components/captions/presets";
import { extractNarration, extractTaggedNarration, stripDeliveryTags } from "./lib/script";
import { BRANDS_DIR, loadBrand, loadProject, projectDir, projectLanguage, regenerateRegistry, stage, validate, whisperModel } from "./lib/project";
import { CAPTION_PRESETS } from "../src/components/captions/presets";
import { THEMES } from "../src/themes/tokens";
import { addLesson, lessonsFor, retireLesson } from "./lib/lessons";
import { formatReport, LEXICON_FILE, pronunciationReport, readLexicon, removePronunciation, setPronunciation, ttsPronunciations } from "./lib/pronounce";
import { pronunciationSample } from "./lib/pronounce-sample";
import { buildTechniqueIndex, ingestVideo, libraryStatus, markAnalyzed, searchTechniques, VIDEO_EXT } from "./lib/reference-library";
import { contactSheet, renderProject, renderStills, type Quality } from "./lib/render";
import { runQa } from "./lib/qa";
import { deliver, deliveryRoot } from "./lib/deliver";
import { kokoroVoiceInfo } from "../src/providers/tts/voices";
import { renderCover } from "./lib/cover";
import { assetCommand, blenderDoctor } from "./lib/assets/cli";
import { audioCommand } from "./lib/audio/cli";
import { BLENDER_COMPONENT, renderScene, type BlenderQuality } from "./lib/blender";
import { addRequest, getApprovals, getRequests, getSceneApprovals, getStatus, pipelineState, resolveRequest, setStatus } from "./lib/workspace-state";
import { c, ffprobe, loadEnv, parseArgs, PUBLIC_DIR, py, PY, readJson, ROOT, run, sha256File, writeJson } from "./lib/util";
import { viralCommand, ytDlp } from "./lib/viral";
import { logoCommand } from "./lib/logos";

loadEnv();
const { pos, flags } = parseArgs(process.argv.slice(2));
const cmd = pos[0];
const id = pos[1];

const need = (v: string | undefined, what: string) => {
  if (!v) {
    console.error(c.red(`missing ${what}`));
    process.exit(2);
  }
  return v;
};

export { extractNarration };

function manifestUpdate(pid: string, stageName: string, data: Record<string, unknown>) {
  const p = path.join(projectDir(pid), "manifest.json");
  const m = fs.existsSync(p) ? readJson<Record<string, unknown>>(p) : { project: pid, stages: {} };
  (m.stages as Record<string, unknown>)[stageName] = { ...data, at: new Date().toISOString() };
  writeJson(p, m);
}

async function main() {
  switch (cmd) {
    case "doctor": {
      const checks: Array<[string, () => string]> = [
        ["node", () => process.version],
        ["ffmpeg", () => run("ffmpeg", ["-version"], { quiet: true }).stdout.split("\n")[0]],
        ["ffprobe", () => run("ffprobe", ["-version"], { quiet: true }).stdout.split("\n")[0]],
        ["remotion", () => JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/remotion/package.json"), "utf8")).version],
        ["python venv", () => (fs.existsSync(PY) ? run(PY, ["--version"], { quiet: true }).stdout.trim() : (() => { throw new Error("missing .venv — run `npm run fv -- setup-python`"); })())],
        ["faster-whisper", () => run(PY, ["-c", "import faster_whisper;print(faster_whisper.__version__)"], { quiet: true }).stdout.trim()],
        ["kokoro", () => run(PY, ["-c", "import kokoro;print('ok')"], { quiet: true }).stdout.trim()],
        ["fonts", () => ["GoogleSans-Variable.ttf", "JetBrainsMono-Variable.ttf"].map((f) => (fs.existsSync(path.join(PUBLIC_DIR, "fonts", f)) ? f : `MISSING ${f}`)).join(", ")],
        ["yt-dlp (viral)", () => run(ytDlp(), ["--version"], { quiet: true }).stdout.trim()],
        ["sfx library", () => `${fs.readdirSync(path.join(PUBLIC_DIR, "sfx")).filter((f) => f.endsWith(".wav")).length} sounds`],
      ];
      let bad = 0;
      for (const [name, fn] of checks) {
        try {
          console.log(`${c.green("✔")} ${name.padEnd(15)} ${fn()}`);
        } catch (e) {
          bad++;
          console.log(`${c.red("✖")} ${name.padEnd(15)} ${(e as Error).message.split("\n")[0]}`);
        }
      }
      console.log(c.bold("\nTTS providers"));
      for (const p of Object.values(TTS_PROVIDERS)) {
        const a = p.available();
        console.log(`  ${a.ok ? c.green("available") : c.yellow("unavailable")} ${p.id.padEnd(12)} ${p.paid ? c.yellow("PAID") : "free/local"} ${a.reason ?? ""}`);
      }
      console.log(c.bold("\nOptional asset providers (keys in .env)"));
      for (const k of ["FAL_KEY", "OPENAI_API_KEY", "PEXELS_API_KEY", "UNSPLASH_ACCESS_KEY", "FREESOUND_API_KEY"]) console.log(`  ${process.env[k] ? c.green("set") : c.dim("not set")} ${k}`);
      process.exit(bad ? 1 : 0);
    }

    case "setup-python": {
      if (!fs.existsSync(PY)) run("uv", ["venv", "--python", "3.12", ".venv"]);
      run("uv", ["pip", "install", "--python", PY, "-r", "tools/python/requirements.txt"]);
      break;
    }

    case "new": {
      const pid = need(id, "project id");
      const dir = projectDir(pid);
      if (fs.existsSync(dir)) throw new Error(`projects/${pid} already exists`);
      const tpl = path.join(ROOT, "templates/project");
      fs.cpSync(tpl, dir, { recursive: true });
      // fill placeholders in every text file of the template
      const fill = (d: string) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const f = path.join(d, e.name);
          if (e.isDirectory()) fill(f);
          else if (/\.(md|json|tsx?)$/.test(e.name)) fs.writeFileSync(f, fs.readFileSync(f, "utf8").replaceAll("__ID__", pid).replaceAll("__TITLE__", String(flags.title ?? pid)));
        }
      };
      fill(dir);
      console.log(c.green(`✔ created projects/${pid} — next: write brief.md, research.md, hooks.json, script.md (see skills/full-visual/SKILL.md)`));
      break;
    }

    case "list": {
      // presets and building blocks available to storyboards
      console.log(c.bold("styles (storyboard.style)"), Object.keys(THEMES).join(", "));
      console.log(c.bold("caption presets (captions.preset)"), Object.keys(CAPTION_PRESETS).join(", "));
      const brands = fs.existsSync(BRANDS_DIR) ? fs.readdirSync(BRANDS_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")) : [];
      console.log(c.bold("brands (storyboard.brand)"), brands.join(", "));
      const sfx = readJson<{ sounds: Record<string, { category: string; durationSec: number }> }>(path.join(PUBLIC_DIR, "sfx", "manifest.json"));
      console.log(c.bold("sfx (sfx[].sound)"), Object.entries(sfx.sounds).map(([k, v]) => `${k}(${v.category})`).join(", "));
      console.log(c.bold("generic scenes"), "Stage, Solid, BrandSample, BlenderShot (Blender-rendered 3D; see fv blender)  — project scenes live in projects/<id>/scenes/index.tsx");
      console.log(c.bold("transitions"), "cut, crossfade, blur, push-up, push-left, whip-up, zoom-through, iris");
      console.log(c.bold("presenter poses"), "idle, wave, point-up, point-side, open-palm, shrug, think, hold-card, hidden");
      break;
    }

    case "voice": {
      const pid = need(id, "project id");
      const dir = projectDir(pid);
      // brand default voice applies only when no provider flag is given
      let brandVoice: { provider?: string; voice?: string; speed?: number } = {};
      try {
        brandVoice = loadBrand(loadProject(pid).project.brand).voice ?? {};
      } catch {
        /* storyboard/brand not ready yet: use built-in defaults */
      }
      const provider = String(flags.provider ?? brandVoice.provider ?? "kokoro");
      if (!flags.provider && brandVoice.provider) {
        if (flags.voice === undefined && brandVoice.voice) flags.voice = brandVoice.voice;
        if (flags.speed === undefined && brandVoice.speed) flags.speed = String(brandVoice.speed);
      }
      const target = path.join(dir, "narration.wav");
      if (provider === "import") {
        const src = need(flags.file as string, "--file <audio>");
        run("ffmpeg", ["-v", "error", "-y", "-i", src, "-ac", "1", "-ar", "48000", target]);
        manifestUpdate(pid, "voice", { provider: "import", source: path.basename(src), language: flags.language ? String(flags.language).toLowerCase().slice(0, 2) : "en", sha256: sha256File(target) });
        fs.rmSync(path.join(dir, "tts-timings.json"), { force: true });
        console.log(c.green(`✔ imported ${src} → projects/${pid}/narration.wav (${ffprobe(target).duration.toFixed(2)}s)`));
        break;
      }
      const text = extractNarration(fs.readFileSync(path.join(dir, "script.md"), "utf8"));
      // pronunciation gate: every unknown/guessed name, brand or code needs the user's answer before voicing
      const pronVoice = (flags.voice as string | undefined) ?? (provider === "kokoro" ? "af_heart" : undefined);
      const pr = pronunciationReport(dir, provider === "kokoro" ? pronVoice : undefined);
      if (pr.unconfirmed) {
        throw new Error(
          `${pr.unconfirmed} word(s) need a pronunciation answer before voicing:\n${formatReport(pr)}\n\n` +
            `Ask the user how each is said, then:\n  npm run -s fv -- pronounce ${pid} --set "Word=RESPELL-ing" [--this-video]\n  npm run -s fv -- pronounce ${pid} --ok Word   (the voice's own reading is right)\n` +
            `Hear it first: npm run -s fv -- pronounce ${pid} --sample Word [--say RESPELL-ing]`,
        );
      }
      if (!pr.checked) console.log(c.yellow(formatReport(pr)));
      fs.writeFileSync(path.join(dir, "narration.txt"), text + "\n");
      // ElevenLabs v3 reads [audio tags] from the script's `> voice:` notes; captions/alignment keep the plain text
      const tagged = provider === "elevenlabs" && (flags.model === "eleven_v3" || flags.tags) ? extractTaggedNarration(fs.readFileSync(path.join(dir, "script.md"), "utf8")) : undefined;
      if (tagged) {
        if (stripDeliveryTags(tagged) !== text) throw new Error("tagged narration does not reduce to the plain narration — check the `> voice:` notes in script.md");
        fs.writeFileSync(path.join(dir, "narration.tagged.txt"), tagged + "\n");
        console.log(c.dim(`delivery tags applied (${(tagged.match(/\[[^\]]+\]/g) ?? []).length}) → narration.tagged.txt`));
      }
      const pronMap = ttsPronunciations(dir, provider, pronVoice);
      const pron = Object.keys(pronMap).length ? pronMap : undefined;
      if (pron) console.log(c.dim(`pronunciations applied: ${Object.keys(pron).join(", ")}`));
      const r = await synthesize(
        provider,
        text,
        {
          voice: flags.voice as string | undefined,
          speed: flags.speed ? Number(flags.speed) : undefined,
          style: flags.style as string | undefined,
          pauseMs: flags.pause ? Number(flags.pause) : undefined,
          pronunciations: pron,
          model: flags.model as string | undefined,
          stability: flags.stability !== undefined ? Number(flags.stability) : undefined,
          ttsText: tagged,
        },
        { allowPaid: Boolean(flags["allow-paid"]), project: pid },
      );
      fs.copyFileSync(r.audioPath, target);
      if (r.timingsPath) fs.copyFileSync(r.timingsPath, path.join(dir, "tts-timings.json"));
      else fs.rmSync(path.join(dir, "tts-timings.json"), { force: true });
      // narration language: --language, else the Kokoro voice's own language (ef_dora → es), else English
      const voiceLang = flags.language ? String(flags.language).toLowerCase().slice(0, 2) : provider === "kokoro" ? (kokoroVoiceInfo(String(flags.voice ?? "af_heart"))?.lang ?? "en") : "en";
      manifestUpdate(pid, "voice", { provider, cached: r.cached, meta: r.meta, language: voiceLang, sha256: sha256File(target) });
      setStatus(pid, { stage: "voice", step: `Narration generated (${provider})`, done: true, actor: "voice" });
      console.log(c.green(`✔ narration (${provider}${r.cached ? ", cached" : ""}) → projects/${pid}/narration.wav  ${ffprobe(target).duration.toFixed(2)}s`));
      break;
    }

    case "align": {
      const pid = need(id, "project id");
      const dir = projectDir(pid);
      const audio = path.join(dir, "narration.wav");
      if (!fs.existsSync(audio)) throw new Error("narration.wav missing — run `fv voice` first");
      const txt = path.join(dir, "narration.txt");
      if (!fs.existsSync(txt)) fs.writeFileSync(txt, extractNarration(fs.readFileSync(path.join(dir, "script.md"), "utf8")) + "\n");
      const wj = path.join(dir, "review", "whisper.json");
      fs.mkdirSync(path.dirname(wj), { recursive: true });
      const prompt = fs.readFileSync(txt, "utf8").slice(0, 800);
      setStatus(pid, { stage: "voice", step: "Aligning words (faster-whisper)", actor: "align" });
      const lang = projectLanguage(pid, flags.language as string | undefined);
      py("transcribe.py", [audio, wj, "--model", String(flags.model ?? whisperModel("small", lang)), "--language", lang, "--prompt", prompt]);
      const args = [txt, wj, path.join(dir, "words.json"), "--audio", audio];
      const tts = path.join(dir, "tts-timings.json");
      if (fs.existsSync(tts)) args.push("--tts", tts);
      const r = py("align.py", args, { allowFail: true });
      const words = readJson<{ stats: Record<string, number> }>(path.join(dir, "words.json"));
      manifestUpdate(pid, "align", { stats: words.stats, status: r.status === 0 ? "ok" : "too-many-interpolated" });
      if (r.status !== 0) throw new Error(`alignment produced too many interpolated words: ${JSON.stringify(words.stats)}`);
      setStatus(pid, { stage: "voice", step: `Aligned ${words.stats.words ?? "?"} words`, done: true, actor: "align" });
      console.log(c.green(`✔ words.json ${JSON.stringify(words.stats)}`));
      break;
    }

    case "validate": {
      const pid = need(id, "project id");
      const r = validate(pid, { strict: Boolean(flags.strict) });
      r.warnings.forEach((w) => console.log(c.yellow(`warn  ${w}`)));
      r.errors.forEach((e) => console.log(c.red(`error ${e}`)));
      if (r.ok) console.log(c.green(`✔ ${pid} valid — ${r.resolved!.scenes.length} scenes, ${r.resolved!.durationInFrames} frames (${(r.resolved!.durationInFrames / r.resolved!.fps).toFixed(2)}s)`));
      process.exit(r.ok ? 0 : 1);
    }

    case "stage": {
      const pid = need(id, "project id");
      const r = stage(pid);
      console.log(c.green(`✔ staged ${pid} (${r.durationInFrames} frames) — open with npm run studio`));
      break;
    }

    case "registry": {
      regenerateRegistry();
      break;
    }

    case "asset": {
      await assetCommand(pos[1], pos.slice(2), flags);
      break;
    }

    case "audio": {
      // sound design engine: library, Openverse retrieval, event-driven planning, audio-only mix/remix, A/B QC
      await audioCommand(pos[1], pos.slice(2), flags);
      break;
    }

    case "blender": {
      // fv blender doctor | fv blender <id> [--scene s] [--quality preview|final] [--engine eevee|cycles]
      if (id === "doctor" || !id) {
        await blenderDoctor();
        break;
      }
      const quality = ((flags.quality as string) ?? "preview") as BlenderQuality;
      if (quality !== "preview" && quality !== "final") throw new Error("--quality must be preview or final");
      const rep = validate(id);
      if (!rep.ok || !rep.resolved) throw new Error(rep.errors.join("\n"));
      const scenes = rep.resolved.scenes.filter((s) => s.component === BLENDER_COMPONENT && (!flags.scene || s.id === flags.scene));
      if (!scenes.length) throw new Error(`no ${BLENDER_COMPONENT} scene${flags.scene ? ` "${flags.scene}"` : ""} in ${id}`);
      for (const [i, s] of scenes.entries()) {
        setStatus(id, { stage: "build", scene: s.id, step: `Blender ${quality} render: ${s.id}`, progress: { done: i, total: scenes.length }, actor: "blender" });
        let last = 0;
        const info = await renderScene(rep.resolved, s, quality, {
          engine: flags.engine as "eevee" | "cycles" | undefined,
          onLine: (l) => {
            const m = /Saved: '.*\/(\d{4})\.png'/.exec(l);
            if (m && Date.now() - last > 3000) {
              last = Date.now();
              console.log(c.dim(`  frame ${Number(m[1])}`));
            }
            if (/Error|Traceback/.test(l)) console.log(c.red(l));
          },
        });
        console.log(c.green(`✔ ${s.id}: ${info.cached ? "cached" : `rendered in ${info.renderSeconds}s`} — ${info.frames} frames (step ${info.step}) → projects/${id}/assets/${info.dir}`));
        manifestUpdate(id, `blender-${s.id}-${quality}`, { dir: info.dir, hash: info.hash, frames: info.frames, step: info.step, engine: info.engine, seconds: info.renderSeconds ?? 0, cached: info.cached });
      }
      setStatus(id, { stage: "build", step: `Blender ${quality} renders ready — run fv stage`, done: true, actor: "blender" });
      break;
    }

    case "render": {
      const pid = need(id, "project id");
      const quality = (flags.quality as Quality) ?? "final";
      const file = await renderProject(pid, { quality, scene: flags.scene as string | undefined, concurrency: flags.concurrency ? Number(flags.concurrency) : undefined, audioEngine: flags["audio-engine"] === "remotion" ? "remotion" : "fv" });
      manifestUpdate(pid, `render-${flags.scene ? `scene-${flags.scene}` : quality}`, { file: path.relative(ROOT, file) });
      if (!flags["no-qa"] && !flags.scene) {
        setStatus(pid, { stage: "final", step: "Running QA checks", actor: "render" });
        runQa(pid, file, { sync: !flags["no-sync"] });
      }
      setStatus(pid, { stage: "final", scene: flags.scene as string | undefined, step: `Rendered ${path.relative(ROOT, file)}`, done: true, actor: "render" });
      break;
    }

    case "status": {
      // live production status shown in the workspace: fv status <id> --step "Building ScanScene" [--stage build] [--scene scan] [--progress 4/8] [--done]
      const pid = need(id, "project id");
      if (!flags.step) {
        console.log(JSON.stringify(getStatus(pid), null, 2));
        break;
      }
      const prog = typeof flags.progress === "string" ? /^(\d+)\/(\d+)$/.exec(flags.progress) : null;
      setStatus(pid, {
        step: String(flags.step),
        stage: flags.stage ? String(flags.stage) : undefined,
        scene: flags.scene ? String(flags.scene) : undefined,
        progress: prog ? { done: Number(prog[1]), total: Number(prog[2]) } : undefined,
        done: Boolean(flags.done),
        actor: flags.actor ? String(flags.actor) : "agent",
      });
      console.log(c.green(`✔ status: ${flags.step}`));
      // finishing a reel delivers it to the phone folder (Google Drive for desktop / FV_DELIVER_DIR); FV_AUTO_DELIVER=0 turns it off
      if (flags.done && flags.stage === "final" && process.env.FV_AUTO_DELIVER !== "0" && fs.existsSync(path.join(projectDir(pid), "out", `${pid}-final.mp4`))) {
        try {
          const r = deliver(pid);
          console.log(c.green(`✔ delivered → ${r.dir}`) + c.dim(`  (${r.via}; ${r.files.map((f) => `${f.name} ${f.status}`).join(", ")})`));
        } catch (e) {
          console.log(c.yellow(`  not delivered: ${(e as Error).message}`));
        }
      }
      break;
    }

    case "deliver": {
      // fv deliver <id> [--dir <folder>] [--force] [--dry-run] — copy final MP4 + cover + caption + SRT to the synced phone folder
      if (flags.where || !id) {
        const t = deliveryRoot(typeof flags.dir === "string" ? flags.dir : undefined);
        console.log(t ? `${t.root}  (${t.via})` : "no delivery folder: install Google Drive for desktop and sign in, or set FV_DELIVER_DIR");
        break;
      }
      const r = deliver(id, { dir: typeof flags.dir === "string" ? flags.dir : undefined, force: Boolean(flags.force), dryRun: Boolean(flags["dry-run"]), video: typeof flags.video === "string" ? flags.video : undefined });
      console.log(c.green(`✔ ${flags["dry-run"] ? "would deliver" : "delivered"} → ${r.dir}`) + c.dim(`  (${r.via})`));
      for (const f of r.files) console.log(`  ${f.status === "copied" ? c.green("●") : c.dim("○")} ${f.name}  ${c.dim(f.status)}`);
      break;
    }

    case "requests": {
      // change requests queued from the workspace: fv requests <id> [--all] | --done <reqId> [--note "..."] | --add "text" [--scene s]
      const pid = need(id, "project id");
      if (flags.add) {
        const r = addRequest(pid, String(flags.add), flags.scene ? String(flags.scene) : undefined);
        console.log(c.green(`✔ added ${r.id}`));
        break;
      }
      if (flags.done) {
        resolveRequest(pid, String(flags.done), flags.note ? String(flags.note) : undefined);
        console.log(c.green(`✔ ${flags.done} marked done`));
        break;
      }
      const list = getRequests(pid).filter((r) => flags.all || r.status === "open");
      if (!list.length) console.log(c.dim("no open requests"));
      for (const r of list) console.log(`${r.id}  ${r.status.padEnd(4)}  ${r.scene ? `[${r.scene}] ` : ""}${r.text}${r.note ? c.dim(`  — ${r.note}`) : ""}`);
      break;
    }

    case "approvals": {
      // fv approvals <id>  — approval states set in the workspace (approved / stale / none) and approved scenes
      const pid = need(id, "project id");
      const a = getApprovals(pid);
      for (const [k, v] of Object.entries(a)) console.log(`${k.padEnd(11)} ${v.state === "approved" ? c.green(v.state) : v.state === "stale" ? c.yellow(v.state) : c.dim(v.state)}${v.at ? c.dim(`  ${v.at}`) : ""}`);
      const sc = getSceneApprovals(pid);
      console.log(c.bold("approved scenes (locked)"), Object.keys(sc).join(", ") || "none");
      const ps = pipelineState(pid);
      console.log(c.bold("pipeline"), ps.stages.map((st) => `${st.stage}${st.done ? "✓" : ""}`).join(" → "), c.dim(`(current: ${ps.current})`));
      break;
    }

    case "qa": {
      const pid = need(id, "project id");
      const file = (flags.file as string) ?? path.join(projectDir(pid), "out", `${pid}-final.mp4`);
      runQa(pid, path.resolve(file), { sync: !flags["no-sync"] });
      break;
    }

    case "cover": {
      // fv cover <id> [--frame N] [--title "…"] [--highlight word] [--kicker "…"] [--title-y px] [--scrim 0..1] [--no-title]
      const pid = need(id, "project id");
      const r = validate(pid);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      stage(pid);
      const num = (v: unknown) => (v === undefined ? undefined : Number(v));
      const out = renderCover(pid, r.resolved!, {
        frame: num(flags.frame),
        title: flags.title === undefined ? undefined : String(flags.title),
        highlight: flags.highlight === undefined ? undefined : String(flags.highlight),
        kicker: flags.kicker === undefined ? undefined : String(flags.kicker),
        titleY: num(flags["title-y"]),
        scrim: num(flags.scrim),
        noTitle: Boolean(flags["no-title"]),
      });
      console.log(c.green(`✔ cover → ${path.relative(ROOT, out.cover)} (frame ${out.spec.frame}${out.spec.title ? `, "${out.spec.title.replace(/\n/g, " / ")}"` : ", no title"})`));
      console.log(c.dim(`  grid crop check: ${path.relative(ROOT, out.gridCheck)} · options saved in projects/${pid}/cover.json`));
      break;
    }

    case "stills": {
      const pid = need(id, "project id");
      const r = validate(pid);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const res = r.resolved!;
      const frames = flags.frames
        ? String(flags.frames).split(",").map(Number)
        : res.scenes.flatMap((s) => [s.startFrame + Math.min(12, Math.floor((s.endFrame - s.startFrame) / 4)), Math.floor((s.startFrame + s.endFrame) / 2), s.endFrame - 2]);
      const out = path.join(projectDir(pid), "review", "stills");
      fs.rmSync(out, { recursive: true, force: true });
      setStatus(pid, { stage: "build", step: `Rendering ${frames.length} stills`, progress: { done: 0, total: frames.length }, actor: "stills" });
      const files = renderStills(pid, frames, out, { scale: flags.scale ? Number(flags.scale) : 0.5 });
      // tile
      run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-pattern_type", "glob", "-i", path.join(out, "f*.png"), "-vf", `scale=270:-2,tile=${Math.min(6, files.length)}x${Math.ceil(files.length / 6)}:padding=4:color=0x202024`, "-frames:v", "1", path.join(out, "sheet.jpg")], { quiet: true });
      setStatus(pid, { stage: "build", step: `${files.length} stills rendered for review`, done: true, actor: "stills" });
      console.log(c.green(`✔ ${files.length} stills → ${path.relative(ROOT, out)}/sheet.jpg`));
      break;
    }

    case "contact-sheet": {
      const file = need(id, "video file");
      const every = Number(flags.every ?? 1);
      const d = ffprobe(file).duration;
      const times = Array.from({ length: Math.floor(d / every) }, (_, i) => i * every + every / 2);
      const out = (flags.out as string) ?? file.replace(/\.mp4$/, "-contact.jpg");
      contactSheet(file, times, out, { cols: Number(flags.cols ?? 8) });
      console.log(c.green(`✔ ${out}`));
      break;
    }

    case "words": {
      // print word ids + times for writing word-pinned storyboard events
      const pid = need(id, "project id");
      const wp = path.join(projectDir(pid), "words.json");
      if (!fs.existsSync(wp)) throw new Error(`no words.json — run \`fv align ${pid}\``);
      const ws = readJson<{ words: Array<{ id: number; text: string; start: number; end: number; interpolated?: boolean }> }>(wp).words;
      const rows = ws.map((w) => `w${w.id}`.padEnd(6) + `${w.start.toFixed(2)}–${w.end.toFixed(2)}`.padEnd(13) + w.text + (w.interpolated ? "  (interpolated)" : ""));
      console.log(rows.join("\n"));
      break;
    }

    case "srt": {
      const pid = need(id, "project id");
      const { project, words } = loadProject(pid);
      if (!words) throw new Error("no words.json");
      let brandForCaptions = null;
      try {
        brandForCaptions = loadBrand(project.brand);
      } catch {
        /* default brand */
      }
      const phrases = segmentPhrases(words.words, { ...projectCaptionPreset(project.captions, brandForCaptions as Parameters<typeof projectCaptionPreset>[1]).segment, breaksBefore: project.captions.breaksBefore });
      const ts = (s: number) => {
        const ms = Math.round(s * 1000);
        const h = Math.floor(ms / 3600000);
        const m = Math.floor((ms % 3600000) / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
      };
      const byId = new Map(words.words.map((w) => [w.id, w]));
      const srt = phrases.map((p, i) => `${i + 1}\n${ts(p.start)} --> ${ts(phrases[i + 1] ? Math.min(phrases[i + 1].start, p.end + 1.2) : p.end + 0.8)}\n${p.wordIds.map((x) => byId.get(x)!.text).join(" ")}\n`).join("\n");
      const out = path.join(projectDir(pid), "out", `${pid}.srt`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, srt);
      console.log(c.green(`✔ ${path.relative(ROOT, out)} (${phrases.length} cues)`));
      break;
    }

    case "sfx": {
      py("sfx_synth.py", [path.join(PUBLIC_DIR, "sfx"), "--music", path.join(PUBLIC_DIR, "music")]);
      break;
    }

    case "ref-ingest": {
      // cached extraction for a folder (or one file) of reference videos → references/library/<slug>/raw
      const target = path.resolve(need(id, "reference folder or video"));
      const files = fs.statSync(target).isDirectory() ? fs.readdirSync(target).filter((f) => VIDEO_EXT.test(f)).sort().map((f) => path.join(target, f)) : [target];
      const only = flags.only ? String(flags.only).split(",") : null;
      for (const f of files) {
        if (only && !only.some((o) => f.includes(o))) continue;
        const t0 = Date.now();
        const { entry, skipped } = ingestVideo(f, { force: !!flags.force, transcribe: flags["no-transcribe"] ? false : true });
        console.log(skipped ? c.dim(`· ${entry.slug} unchanged (cached)`) : c.green(`✔ ${entry.slug} ${entry.duration.toFixed(1)}s — ${entry.extract.cuts} cuts, ${entry.extract.changes} changes, ${entry.extract.strips} strips, ${entry.extract.transcriptWords ?? "no"} words (${((Date.now() - t0) / 1000).toFixed(0)}s)`));
      }
      console.log(libraryStatus());
      break;
    }

    case "style-sheet": {
      run(path.join(ROOT, "node_modules", ".bin", "tsx"), [path.join(ROOT, "scripts", "style-sheet.ts"), ...process.argv.slice(3)]);
      break;
    }

    case "technique-sheet": {
      run(path.join(ROOT, "node_modules", ".bin", "tsx"), [path.join(ROOT, "scripts", "technique-sheet.ts"), ...process.argv.slice(3)]);
      break;
    }

    case "ref-status": {
      console.log(libraryStatus());
      break;
    }

    case "ref-index": {
      const list = buildTechniqueIndex();
      const by: Record<string, number> = {};
      for (const t of list) by[t.status] = (by[t.status] ?? 0) + 1;
      console.log(c.green(`✔ ${list.length} techniques → references/library/TECHNIQUES.md`), JSON.stringify(by));
      break;
    }

    case "viral": {
      viralCommand(pos.slice(1), flags);
      break;
    }

    case "logo": {
      await logoCommand(pos.slice(1), flags);
      break;
    }

    case "ref-search": {
      const q = pos.slice(1).join(" ");
      for (const t of searchTechniques(need(q || undefined, "search words"), Number(flags.limit ?? 12)))
        console.log(`${c.bold(t.id)} — ${t.name} [${t.category}, ${t.status}] seen in ${t.refs.map((r) => r.slug).join(", ")}\n  when: ${t.whenToUse}\n  ${t.usage ? `use:  ${t.usage}` : `plan: ${t.plan || t.howItWorks}`}\n`);
      break;
    }

    case "lesson": {
      // fv lesson add "text" --scope universal|project [--project id] [--tags a,b] [--source feedback]
      // fv lesson list [--project id]   ·   fv lesson retire <n>
      const sub = id;
      if (sub === "add") {
        const text = pos.slice(2).join(" ").trim();
        if (!text) throw new Error('usage: fv lesson add "text" --scope universal|project [--project id]');
        const scope = (flags.scope as string) === "project" ? "project" : "universal";
        const l = addLesson({ text, scope, project: flags.project as string | undefined, source: (flags.source as string) ?? "feedback", tags: flags.tags ? String(flags.tags).split(",") : [] });
        console.log(c.green(`✔ lesson #${l.id} (${l.scope}${l.project ? ` ${l.project}` : ""}) → references/knowledge/LESSONS.md`));
      } else if (sub === "retire") {
        retireLesson(Number(pos[2]));
        console.log(c.green(`✔ retired #${pos[2]}`));
      } else {
        for (const l of lessonsFor(flags.project as string | undefined)) console.log(`#${l.id} [${l.scope}${l.project ? `:${l.project}` : ""}] ${l.text}`);
      }
      break;
    }

    case "pronounce": {
      // fv pronounce [<id>] [--voice v]                         check the script: which words need an answer
      // fv pronounce [<id>] --set "Word=RESPELL-ing" [--this-video] [--note "brand name"]
      // fv pronounce [<id>] --ok Word[,Word]   [--this-video]    the voice's own reading is right
      // fv pronounce [<id>] --remove Word      [--this-video]
      // fv pronounce [<id>] --sample Word [--say RESPELL-ing | --own] [--voice v] [--play]   local Kokoro sample → path (--own = voice's own reading)
      const dir = id ? projectDir(id) : undefined;
      if (id && !fs.existsSync(dir!)) throw new Error(`no project ${id}`);
      const scope = flags["this-video"] ? "project" : "shared";
      if (scope === "project" && !dir) throw new Error("--this-video needs a project id");
      let brandVoice: string | undefined;
      try {
        if (id) brandVoice = loadBrand(loadProject(id).project.brand).voice?.voice;
      } catch {
        /* storyboard not ready yet */
      }
      // the voice this project was last voiced with wins over the brand default (e.g. a Spanish voice)
      let usedVoice: string | undefined;
      try {
        if (dir) usedVoice = (JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")) as { stages?: { voice?: { meta?: { voice?: string } } } }).stages?.voice?.meta?.voice;
      } catch {
        /* not voiced yet */
      }
      const voice = (flags.voice as string | undefined) ?? usedVoice ?? brandVoice;
      if (flags.set) {
        const raw = String(flags.set);
        const i = raw.indexOf("=");
        if (i < 1) throw new Error('usage: --set "Word=RESPELL-ing"');
        setPronunciation(raw.slice(0, i), raw.slice(i + 1), scope, dir, flags.note as string | undefined);
        console.log(c.green(`✔ ${raw.slice(0, i).trim()} → "${raw.slice(i + 1).trim()}" (${scope === "shared" ? `all videos · ${path.relative(ROOT, LEXICON_FILE)}` : `this video · projects/${id}/pronunciations.json`})`));
      } else if (flags.ok) {
        for (const w of String(flags.ok).split(",").map((x) => x.trim()).filter(Boolean)) {
          setPronunciation(w, null, scope, dir);
          console.log(c.green(`✔ ${w}: voice's own reading confirmed (${scope === "shared" ? "all videos" : "this video"})`));
        }
      } else if (flags.remove) {
        removePronunciation(String(flags.remove), scope, dir);
        console.log(c.green(`✔ removed ${flags.remove} (${scope})`));
      } else if (flags.sample) {
        const r = await pronunciationSample({ word: String(flags.sample), say: flags.own ? null : typeof flags.say === "string" && flags.say.trim() ? flags.say : undefined, voice, speed: flags.speed ? Number(flags.speed) : undefined, dir });
        console.log(`${r.cached ? "cached" : "generated"} sample (${r.using}${r.phonemes ? ` · /${r.phonemes}/` : ""}) → ${path.relative(ROOT, r.file)}`);
        if (process.platform === "darwin" && flags.play) run("afplay", [r.file], { quiet: true, allowFail: true });
        break;
      }
      if (dir) {
        const r = pronunciationReport(dir, voice);
        console.log(formatReport(r));
        if (r.unconfirmed) console.log(c.yellow(`\n${r.unconfirmed} word(s) need an answer before \`fv voice\` will run.`));
      } else if (!flags.set && !flags.ok && !flags.remove) {
        const l = readLexicon();
        for (const [w, e] of Object.entries(l.words)) console.log(`${w} — ${e.say === null ? "fine as is" : `say "${e.say}"`}${e.note ? ` (${e.note})` : ""}`);
        if (!Object.keys(l.words).length) console.log("shared pronunciation list is empty");
      }
      break;
    }

    case "ref-done": {
      markAnalyzed(need(id, "library slug"));
      console.log(libraryStatus());
      break;
    }

    case "analyze-reference": {
      const file = path.resolve(need(id, "reference video"));
      const out = path.resolve((flags.out as string) ?? path.join(ROOT, "references"));
      fs.mkdirSync(path.join(out, "extracted-frames"), { recursive: true });
      fs.mkdirSync(path.join(out, "analysis"), { recursive: true });
      const meta = ffprobe(file);
      writeJson(path.join(out, "analysis", "metadata.json"), meta);
      run("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", "fps=1", "-q:v", "3", path.join(out, "extracted-frames", "t%03d.jpg")]);
      run("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", "fps=1/2,scale=240:-1,tile=7x5:padding=6:margin=6:color=0x111111", "-frames:v", "1", "-q:v", "2", path.join(out, "contact-sheet.jpg")]);
      const sc = run("ffmpeg", ["-hide_banner", "-i", file, "-vf", "select='gt(scene,0.08)',showinfo", "-f", "null", "-"], { quiet: true }).stderr;
      const cuts = [...sc.matchAll(/pts_time:([\d.]+)/g)].map((m) => parseFloat(m[1]));
      writeJson(path.join(out, "analysis", "scene-changes.json"), { threshold: 0.08, times: cuts });
      py("transcribe.py", [file, path.join(out, "analysis", "reference-transcript.json"), "--model", "small.en"]);
      const eb = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { quiet: true }).stderr;
      fs.writeFileSync(path.join(out, "analysis", "loudness.txt"), eb.slice(eb.lastIndexOf("Summary:")));
      console.log(c.green(`✔ analysis written to ${path.relative(ROOT, out)} (${meta.video?.width}x${meta.video?.height}, ${meta.duration.toFixed(2)}s, ${cuts.length} visual changes). Continue with the reference-analysis skill for the qualitative breakdown.`));
      break;
    }

    default:
      console.log(`fv — Full Visual Studio

  doctor                         check environment and providers
  list                           styles, caption presets, brands, sfx, transitions, poses
  setup-python                   create .venv with tools/python/requirements.txt
  new <id> [--title "..."]       scaffold projects/<id> from templates/project
  voice <id> [--provider kokoro|macos-say|elevenlabs|openai|fish-audio|import] [--voice v] [--speed 1.1] [--file a.wav] [--model eleven_v3] [--stability 0|0.5|1] [--tags] [--allow-paid]
  ref-ingest <folder|video> [--only a,b] [--force]  cached reference extraction → references/library
  ref-status                     reference library status
  technique-sheet [--demos a,b]  render learned-technique demos → previews/techniques/contact-sheet.jpg
  style-sheet [--styles a,b]     re-skin a project in every brand drawing style → previews/styles/ (Brands page cards)
  ref-done <slug>                mark a library entry analysed (needs analysis.json)
  ref-index                      merge analyses → references/library/techniques.json + TECHNIQUES.md
  lesson add|list|retire         permanent design lessons (universal vs project feedback)
  pronounce [id] [--set W=SAY | --ok W | --sample W [--say SAY|--own] [--play]] [--this-video]
                                 pronunciation check (fv voice refuses until every flagged word is answered)
  logo search <q>|add <name…>|list|check <project>
                                 real brand/app logos (CC0/MIT sets via Iconify) → public/logos, <Logo name/> in scenes
  viral search "<q>"|hashtag <t>|channel <url>|tiktok <url>|top <f…>|ref <url> --dir D|analyze <json>
                                 find shorts that already went viral + measure them (fv-viral-research)
  ref-search <words>             find techniques for a new video (retrieve, don't re-analyse)
  align <id> [--model m] [--language es]  faster-whisper (+TTS timings) → words.json (language follows the voice)
  validate <id> [--strict]       schema + timeline validation
  stage <id>                     resolve timeline, copy media to public/, register composition
  stills <id> [--frames 0,30]    render review stills + sheet
  render <id> [--quality draft|final] [--scene <sceneId>] [--no-qa] [--no-sync] [--audio-engine fv|remotion]
                                 picture renders muted; the sound engine mixes + masters audio and muxes it
  qa <id> [--file video.mp4]     automated QA + contact sheets
  srt <id>                       export captions as SRT
  cover <id> [--frame N] [--title "…"] [--highlight word] [--kicker "…"] [--no-title]
                                 cover image from a real frame + headline → out/cover/ (+ 3:4 grid crop check)
  deliver <id> [--dir d] [--video f] [--force] [--dry-run]   copy final MP4 + cover + caption + SRT to Google Drive (auto on status --stage final --done); deliver --where shows the folder
  words <id>                     list word ids and times (for "w12" event refs)
  status <id> --step "..." [--stage s] [--scene id] [--progress 3/8] [--done]   live status for the workspace
  requests <id> [--all] [--done <reqId> --note "..."] [--add "text" --scene id] change requests from the workspace
  approvals <id>                 approval states, locked scenes, pipeline stage
  (workspace: npm run workspace → http://127.0.0.1:4310)
  asset <sub> …                  3D/asset library + router: list|search|show|route|fetch|add|thumb|inspect|approve|engine
  blender <id> [--scene s] [--quality preview|final] [--engine eevee|cycles]
                                 render BlenderShot scenes (cached by job hash; then fv stage); blender doctor
  registry                       regenerate src/generated/projects.ts from staged projects
  sfx                            regenerate the original SFX + music library
  audio <sub> …                  sound engine: library|seed|openverse|fetch|approve|plan|apply|mix|remix|compare
                                 (fv audio for help; remix = new audio on an existing render, no visual re-render)
  contact-sheet <video> [--every 1]
  analyze-reference <video>      metadata, frames, cuts, transcript, loudness`);
  }
}

main().catch((e) => {
  console.error(c.red(`✖ ${(e as Error).message}`));
  process.exit(1);
});
