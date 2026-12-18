import fs from "node:fs";
import path from "node:path";
import { ProjectSchema, type Project } from "../../src/schemas/storyboard";
import { validateWords, WordsFileSchema, type WordsFile } from "../../src/schemas/words";
import { BrandSchema, DEFAULT_BRAND, type Brand } from "../../src/schemas/brand";
import { CharacterSchema, type Character } from "../../src/schemas/character";
import { effectivePresenter, resolveProject, TimelineError, type ResolvedProject } from "../../src/storyboard/timeline";
import { directionWarnings } from "./direction-checks";
import { stageBlenderScenes } from "./blender";
import { c, ffprobe, PROJECTS_DIR, PUBLIC_DIR, readJson, ROOT, sha256File, writeJson } from "./util";

export const projectDir = (id: string) => path.join(PROJECTS_DIR, id);

export const BRANDS_DIR = path.join(ROOT, "brands");
export const CHARACTERS_DIR = path.join(PUBLIC_DIR, "characters");

/** Load public/characters/<id>/character.json and check every pose image exists. */
export function loadCharacter(id: string): Character {
  const f = path.join(CHARACTERS_DIR, id, "character.json");
  if (!fs.existsSync(f)) throw new Error(`presenter character "${id}" not found at public/characters/${id}/character.json (built-in: "nova")`);
  const r = CharacterSchema.safeParse(readJson(f));
  if (!r.success) throw new Error(`public/characters/${id}/character.json invalid:\n${r.error.issues.map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  for (const [pose, p] of Object.entries(r.data.poses)) {
    if (!p || !fs.existsSync(path.join(CHARACTERS_DIR, id, p.file))) throw new Error(`character "${id}" pose "${pose}": missing ${p?.file}`);
  }
  return r.data;
}

/** Load brands/<id>.json ("default" falls back to the empty profile if the file is absent). */
export function loadBrand(id: string): Brand {
  const f = path.join(BRANDS_DIR, `${id}.json`);
  if (!fs.existsSync(f)) {
    if (id === "default") return DEFAULT_BRAND;
    throw new Error(`brand "${id}" not found at brands/${id}.json`);
  }
  const r = BrandSchema.safeParse(readJson(f));
  if (!r.success) throw new Error(`brands/${id}.json invalid:\n${r.error.issues.map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  if (r.data.id !== id) throw new Error(`brands/${id}.json has id "${r.data.id}" (must match file name)`);
  return r.data;
}

export type Loaded = {
  dir: string;
  project: Project;
  words: WordsFile | null;
  audioPath: string | null;
  audioDuration: number | undefined;
};

export function loadProject(id: string): Loaded {
  const dir = projectDir(id);
  const sbPath = path.join(dir, "storyboard.json");
  if (!fs.existsSync(sbPath)) throw new Error(`No storyboard at ${path.relative(ROOT, sbPath)}`);
  const parsed = ProjectSchema.safeParse(readJson(sbPath));
  if (!parsed.success) {
    throw new Error(`storyboard.json invalid:\n${parsed.error.issues.map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  const project = parsed.data;
  if (project.id !== id) throw new Error(`storyboard id "${project.id}" must match folder name "${id}"`);
  let words: WordsFile | null = null;
  let audioPath: string | null = null;
  let audioDuration: number | undefined;
  if (project.narration) {
    audioPath = path.join(dir, project.narration.audio);
    const wp = path.join(dir, project.narration.words);
    if (fs.existsSync(wp)) {
      const w = WordsFileSchema.safeParse(readJson(wp));
      if (!w.success) throw new Error(`words.json invalid:\n${w.error.issues.slice(0, 10).map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
      words = w.data;
    }
    if (fs.existsSync(audioPath)) audioDuration = ffprobe(audioPath).duration;
  }
  return { dir, project, words, audioPath: audioPath && fs.existsSync(audioPath) ? audioPath : null, audioDuration };
}

export type ValidationReport = { ok: boolean; errors: string[]; warnings: string[]; resolved?: ResolvedProject };

export function validate(id: string, opts: { strict?: boolean } = {}): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  let loaded: Loaded;
  try {
    loaded = loadProject(id);
  } catch (e) {
    return { ok: false, errors: [(e as Error).message], warnings };
  }
  const { project, words, audioDuration, audioPath } = loaded;
  if (project.mode === "narrated") {
    if (!audioPath) errors.push(`narration audio missing (${project.narration?.audio}) — run \`fv voice ${id}\` or import a recording`);
    if (!words) errors.push(`words.json missing — run \`fv align ${id}\``);
    if (words && audioPath && words.source.audioSha256 && words.source.audioSha256 !== sha256File(audioPath)) {
      errors.push("words.json was aligned to a different narration file (hash mismatch) — re-run `fv align`");
    }
  }
  if (words) {
    for (const i of validateWords(words, { audioDuration })) (i.level === "error" ? errors : warnings).push(`words: ${i.message}`);
  }
  if (opts.strict) {
    project.scenes.forEach((s) => {
      for (const k of ["intent", "sees", "changes", "why"] as const) if (!s[k]) warnings.push(`scene "${s.id}" missing creative field "${k}"`);
      if (!s.events.length && project.mode === "narrated") warnings.push(`scene "${s.id}" has no narration-linked events`);
      if (!s.render) errors.push(`scene "${s.id}" has no render declaration (render: {engine, skill, concept, assets, technique, reason}) — see skills/fv-3d "Choosing the renderer"`);
      else if (s.render.engine === "blender" && s.component !== "BlenderShot") warnings.push(`scene "${s.id}" declares engine "blender" but uses component ${s.component}`);
      else if ((s.render.engine === "three" || s.render.engine === "mixed") && s.component === "BlenderShot") errors.push(`scene "${s.id}" declares engine "${s.render.engine}" but uses BlenderShot`);
    });
  }
  // sfx files exist
  for (const e of project.sfx) {
    const f = path.join(PUBLIC_DIR, "sfx", `${e.sound}.wav`);
    if (!fs.existsSync(f)) errors.push(`sfx "${e.sound}" not found at public/sfx/${e.sound}.wav (run \`fv sfx\`)`);
  }
  let brand: Brand = DEFAULT_BRAND;
  try {
    brand = loadBrand(project.brand);
  } catch (e) {
    errors.push((e as Error).message);
  }
  let character: Character | undefined;
  const pr = effectivePresenter(project.presenter, brand);
  const charId = pr?.enabled ? pr.character : "nova";
  if (charId !== "nova") {
    try {
      character = loadCharacter(charId);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  let resolved: ResolvedProject | undefined;
  if (!errors.length) {
    try {
      resolved = resolveProject(project, words?.words ?? [], { audioDuration, brand, character });
      if (opts.strict) warnings.push(...directionWarnings(resolved));
    } catch (e) {
      if (e instanceof TimelineError) errors.push(...e.issues);
      else errors.push((e as Error).message);
    }
  }
  return { ok: errors.length === 0, errors, warnings, resolved };
}

/** Copy media into public/_projects/<id>, write resolved.json and regenerate the bundle registry. */
export function stage(id: string): ResolvedProject {
  const rep = validate(id);
  rep.warnings.forEach((w) => console.log(c.yellow(`  warn: ${w}`)));
  if (!rep.ok || !rep.resolved) throw new Error(`Cannot stage "${id}":\n - ${rep.errors.join("\n - ")}`);
  const { project, audioPath } = loadProject(id);
  const out = path.join(PUBLIC_DIR, "_projects", id);
  fs.mkdirSync(out, { recursive: true });
  if (audioPath && project.narration) fs.copyFileSync(audioPath, path.join(out, project.narration.audio));
  // project-local assets (images, svgs) are exposed under _projects/<id>/assets
  const assets = path.join(projectDir(id), "assets");
  // Blender renders are large: only the clip each scene shows is copied (stageBlenderScenes), never the whole folder
  if (fs.existsSync(assets)) fs.cpSync(assets, path.join(out, "assets"), { recursive: true, filter: (src) => !src.startsWith(path.join(assets, "renders")) });
  stageBlenderScenes(rep.resolved).forEach((n) => console.log(c.dim(`  blender: ${n}`)));
  writeJson(path.join(out, "resolved.json"), rep.resolved);
  regenerateRegistry();
  return rep.resolved;
}

/** Write a file only when its content changed (keeps watchers / incremental bundlers quiet). */
function writeIfChanged(file: string, content: string) {
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) return false;
  fs.writeFileSync(file, content);
  return true;
}

/**
 * Regenerate the bundle registry: src/generated/scenes.ts (scene component modules only — what the workspace bundle
 * imports) and src/generated/projects.ts (staged resolved.json files for Remotion Studio/CLI compositions).
 */
export function regenerateRegistry() {
  const base = path.join(PUBLIC_DIR, "_projects");
  const ids = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => fs.existsSync(path.join(base, d, "resolved.json"))).sort() : [];
  const sceneLines = ["// AUTO-GENERATED by `fv stage`. Do not edit by hand.", 'import type { SceneComponent } from "../storyboard/SceneContext";'];
  const sceneEntries: string[] = [];
  const withScenes = fs
    .readdirSync(PROJECTS_DIR)
    .filter((d) => fs.existsSync(path.join(PROJECTS_DIR, d, "scenes", "index.tsx")))
    .sort();
  withScenes.forEach((id, i) => {
    sceneLines.push(`import { scenes as s${i} } from "../../projects/${id}/scenes";`);
    sceneEntries.push(`  ${JSON.stringify(id)}: s${i},`);
  });
  sceneLines.push("");
  sceneLines.push(`export const PROJECT_SCENES: Record<string, Record<string, SceneComponent>> = {\n${sceneEntries.join("\n")}\n};`);
  writeIfChanged(path.join(ROOT, "src/generated/scenes.ts"), sceneLines.join("\n") + "\n");

  const lines = ["// AUTO-GENERATED by `fv stage`. Do not edit by hand.", 'import type { ResolvedProject } from "../storyboard/timeline";', 'export { PROJECT_SCENES } from "./scenes";'];
  const projVars: string[] = [];
  ids.forEach((id, i) => {
    lines.push(`import p${i} from "../../public/_projects/${id}/resolved.json";`);
    projVars.push(`p${i}`);
  });
  lines.push("");
  lines.push(`export const PROJECTS: ResolvedProject[] = [${projVars.join(", ")}] as unknown as ResolvedProject[];`);
  writeIfChanged(path.join(ROOT, "src/generated/projects.ts"), lines.join("\n") + "\n");
}

/**
 * Narration language of a project (ISO 639-1, "en" by default). `fv voice` records it in manifest.json
 * (from --language, or from the Kokoro voice: ef_dora → es); alignment and QA transcribe in that language.
 */
export function projectLanguage(id: string, override?: string): string {
  if (override) return String(override).toLowerCase().slice(0, 2);
  try {
    const m = JSON.parse(fs.readFileSync(path.join(projectDir(id), "manifest.json"), "utf8")) as { stages?: { voice?: { language?: string } } };
    return m.stages?.voice?.language ?? "en";
  } catch {
    return "en";
  }
}
/** faster-whisper model for a language: English-only models are more accurate for English. */
export const whisperModel = (size: "base" | "small", language: string) => (language === "en" ? `${size}.en` : size);
