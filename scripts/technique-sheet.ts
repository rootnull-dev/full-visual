/**
 * Contact sheet of the learned-technique demos (src/compositions/TechniqueGallery.tsx).
 *   npm run -s fv -- technique-sheet [--demos a,b] [--frames 24,56,90] [--scale 0.4]
 * Bundles once (cached under cache/technique-bundle/<hash> while src/ is unchanged), renders 3 stills per demo with
 * the local headless Chrome, and tiles them into previews/techniques/contact-sheet.jpg (labelled).
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { c, parseArgs, PUBLIC_DIR, ROOT, run } from "./lib/util";

const { flags } = parseArgs(process.argv.slice(2));

function walk(d: string): string[] {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
}

async function main() {
  const h = createHash("sha256");
  for (const f of [...walk(path.join(ROOT, "src")), ...walk(path.join(PUBLIC_DIR, "fonts"))].sort()) h.update(f + fs.statSync(f).mtimeMs + fs.statSync(f).size);
  const hash = h.digest("hex").slice(0, 16);
  const bundleDir = path.join(ROOT, "cache", "technique-bundle", hash);
  if (!fs.existsSync(path.join(bundleDir, "index.html"))) {
    fs.rmSync(path.join(ROOT, "cache", "technique-bundle"), { recursive: true, force: true });
    console.log("bundling…");
    await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), outDir: bundleDir, publicDir: PUBLIC_DIR, onProgress: () => undefined });
  } else console.log(c.dim(`bundle cache hit ${hash}`));

  const out = path.join(ROOT, "previews", "techniques");
  fs.mkdirSync(out, { recursive: true });
  const frames = String(flags.frames ?? "24,56,90").split(",").map(Number);
  const scale = Number(flags.scale ?? 0.4);
  const browser = await openBrowser("chrome");
  const all = await selectComposition({ serveUrl: bundleDir, id: "technique-gallery", inputProps: { demo: "all" }, puppeteerInstance: browser });
  const ids = flags.demos ? String(flags.demos).split(",") : ["camera-rig", "exploded-stack", "particles", "magnifier", "cutaway-field", "scan-sweep", "tile-grid", "iso-bars", "caption-colors", "caption-dodge", "cad-cutaway"];
  const tiles: Array<{ file: string; label: string }> = [];
  try {
    for (const demo of ids) {
      const inputProps = { demo };
      const comp = { ...all, durationInFrames: Math.max(...frames) + 1, props: inputProps };
      for (const f of frames) {
        const file = path.join(out, `${demo}-${String(f).padStart(3, "0")}.png`);
        const t0 = Date.now();
        await renderStill({ serveUrl: bundleDir, composition: comp, frame: f, output: file, inputProps, scale, puppeteerInstance: browser, overwrite: true, timeoutInMilliseconds: 60000 });
        tiles.push({ file, label: `${demo} f${f}` });
        console.log(`${demo} f${f} ${Date.now() - t0}ms`);
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
  // labelled tiles → sheet (3 frames per row = one demo per row)
  const tmp = path.join(out, ".tiles");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp);
  tiles.forEach((t, i) =>
    run("ffmpeg", ["-v", "error", "-y", "-i", t.file, "-vf", `scale=300:-2,drawbox=x=0:y=0:w=iw:h=28:color=black@0.65:t=fill,drawtext=text='${t.label}':x=8:y=6:fontsize=17:fontcolor=white:fontfile=/System/Library/Fonts/Supplemental/Arial.ttf`, path.join(tmp, `${String(i).padStart(4, "0")}.png`)], { quiet: true }),
  );
  const cols = frames.length * 2;
  const rows = Math.ceil(tiles.length / cols);
  const sheet = path.join(out, "contact-sheet.jpg");
  run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(tmp, "%04d.png"), "-vf", `tile=${cols}x${rows}:padding=6:margin=6:color=0x202024`, "-frames:v", "1", "-q:v", "3", sheet], { quiet: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(c.green(`✔ ${tiles.length} stills → ${path.relative(ROOT, sheet)}`));
}

main().catch((e) => {
  console.error((e as Error).stack ?? String(e));
  process.exit(1);
});
