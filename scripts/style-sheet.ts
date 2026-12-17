/**
 * Brand style previews: re-skin a real staged project in every brand drawing style and render stills.
 *   npm run -s fv -- style-sheet [--project keyboard-matrix] [--frames 60,400,900] [--thumb 400] [--styles a,b] [--force]
 * Writes previews/styles/<style>-<frame>.jpg (scale 0.5), previews/styles/thumb-<style>.jpg (card thumbnails used by
 * the workspace Brands page) and previews/styles/contact-sheet.jpg. Each style is rendered only when its
 * definition, the project or the code changed (previews/styles/index.json).
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { BrandSchema } from "../src/schemas/brand";
import { BRAND_STYLE_DEFS, applyStyle } from "../src/components/backgrounds/brandStyles";
import { validate } from "./lib/project";
import { c, parseArgs, PUBLIC_DIR, ROOT, run, writeJson } from "./lib/util";

const { flags } = parseArgs(process.argv.slice(2));

function walk(d: string): string[] {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
}

async function main() {
  const projectId = String(flags.project ?? "keyboard-matrix");
  const v = validate(projectId);
  if (!v.resolved) throw new Error(`project ${projectId} does not resolve:\n${v.errors.join("\n")}`);
  const h = createHash("sha256");
  for (const f of [...walk(path.join(ROOT, "src")), ...walk(path.join(PUBLIC_DIR, "fonts"))].sort()) h.update(f + fs.statSync(f).mtimeMs + fs.statSync(f).size);
  const codeHash = h.digest("hex").slice(0, 16);
  const bundleDir = path.join(ROOT, "cache", "style-bundle", codeHash);
  if (!fs.existsSync(path.join(bundleDir, "index.html"))) {
    fs.rmSync(path.join(ROOT, "cache", "style-bundle"), { recursive: true, force: true });
    console.log("bundling…");
    await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), outDir: bundleDir, publicDir: PUBLIC_DIR, onProgress: () => undefined });
  } else console.log(c.dim(`bundle cache hit ${codeHash}`));

  const out = path.join(ROOT, "previews", "styles");
  fs.mkdirSync(out, { recursive: true });
  const indexFile = path.join(out, "index.json");
  const index: Record<string, { hash: string; frames: number[]; thumb: string; at: string }> = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, "utf8")) : {};
  const frames = String(flags.frames ?? "60,400,900").split(",").map(Number);
  const thumbFrame = Number(flags.thumb ?? 400);
  const styles = flags.styles ? String(flags.styles).split(",") : Object.keys(BRAND_STYLE_DEFS);
  const projHash = createHash("sha256").update(JSON.stringify(v.resolved)).digest("hex").slice(0, 12);

  const browser = await openBrowser("chrome");
  try {
    for (const id of styles) {
      const def = BRAND_STYLE_DEFS[id as keyof typeof BRAND_STYLE_DEFS];
      if (!def) throw new Error(`unknown style ${id}`);
      const hash = createHash("sha256").update(JSON.stringify({ def, codeHash, projHash, frames, thumbFrame })).digest("hex").slice(0, 16);
      if (!flags.force && index[id]?.hash === hash && fs.existsSync(path.join(out, `thumb-${id}.jpg`))) {
        console.log(c.dim(`${id}: up to date`));
        continue;
      }
      const raw: Record<string, unknown> = { version: 1, id: `style-${id}`, name: def.label };
      applyStyle(raw, def.id);
      const brand = BrandSchema.parse(raw);
      const project = { ...v.resolved, brandProfile: brand };
      const inputProps = { project, debug: false };
      const composition = await selectComposition({ serveUrl: bundleDir, id: projectId, inputProps, puppeteerInstance: browser });
      for (const f of [...new Set([...frames, thumbFrame])]) {
        const t0 = Date.now();
        const isThumb = f === thumbFrame;
        const png = path.join(out, `.${id}-${f}.png`);
        await renderStill({ serveUrl: bundleDir, composition, frame: f, output: png, inputProps, scale: 0.5, puppeteerInstance: browser, overwrite: true, timeoutInMilliseconds: 90000 });
        if (frames.includes(f)) run("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", "3", path.join(out, `${id}-${String(f).padStart(4, "0")}.jpg`)], { quiet: true });
        if (isThumb) run("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", "scale=216:-2", "-q:v", "4", path.join(out, `thumb-${id}.jpg`)], { quiet: true });
        fs.rmSync(png, { force: true });
        console.log(`${id} f${f} ${Date.now() - t0}ms`);
      }
      index[id] = { hash, frames, thumb: `thumb-${id}.jpg`, at: new Date().toISOString() };
      writeJson(indexFile, index);
    }
  } finally {
    await browser.close({ silent: true });
  }

  // contact sheet: one row per style
  const tmp = path.join(out, ".tiles");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp);
  let n = 0;
  for (const id of Object.keys(BRAND_STYLE_DEFS)) {
    for (const f of frames) {
      const src = path.join(out, `${id}-${String(f).padStart(4, "0")}.jpg`);
      if (!fs.existsSync(src)) continue;
      const label = `${BRAND_STYLE_DEFS[id as keyof typeof BRAND_STYLE_DEFS].label} f${f}`.replace(/'/g, "");
      run("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", `scale=270:-2,drawbox=x=0:y=0:w=iw:h=26:color=black@0.65:t=fill,drawtext=text='${label}':x=8:y=5:fontsize=16:fontcolor=white:fontfile=/System/Library/Fonts/Supplemental/Arial.ttf`, path.join(tmp, `${String(n++).padStart(4, "0")}.png`)], { quiet: true });
    }
  }
  const sheet = path.join(out, "contact-sheet.jpg");
  if (n) run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(tmp, "%04d.png"), "-vf", `tile=${frames.length * 2}x${Math.ceil(n / (frames.length * 2))}:padding=6:margin=6:color=0x202024`, "-frames:v", "1", "-q:v", "3", sheet], { quiet: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(c.green(`✔ styles → ${path.relative(ROOT, sheet)}`));
}

main().catch((e) => {
  console.error((e as Error).stack ?? String(e));
  process.exit(1);
});
