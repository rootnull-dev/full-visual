/**
 * Delivery: copy a finished reel (final MP4 + cover + caption + SRT) into a synced cloud folder so it can be posted
 * from the phone. Google Drive for desktop (the official app) mirrors `~/Library/CloudStorage/GoogleDrive-<account>/My Drive`;
 * whatever lands there syncs to the Drive phone app. No API keys, no network calls from here: the Drive app uploads.
 *
 * Target: `FV_DELIVER_DIR` (any folder) if set, else the first Google Drive "My Drive" found. Files go to
 * `<root>/<Brand> Reels/<YYYY-MM-DD> <title>/`. Only reels whose QA report says 0 fail are delivered (unless forced).
 * Files are written under a temporary name and renamed, so the Drive app never uploads half a video.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadBrand, loadProject, projectDir } from "./project";
import { sha256File } from "./util";

export type DeliverResult = { dir: string; files: Array<{ name: string; status: "copied" | "unchanged" }>; root: string; via: string };

/**
 * Google Drive for desktop "My Drive" folders.
 * - macOS: `~/Library/CloudStorage/GoogleDrive-<account>/My Drive` (one per signed-in account).
 * - Windows: a virtual drive (G: by default, any letter possible) with a `My Drive` folder.
 * - Linux: Google has no desktop client; set FV_DELIVER_DIR (e.g. an rclone mount) or pass --dir.
 * `winDrives` lists the drive roots to probe on Windows (injectable for tests).
 */
export function findDriveRoots(home = os.homedir(), platform: NodeJS.Platform = process.platform, winDrives?: string[]): string[] {
  if (platform === "win32") {
    const roots = winDrives ?? "GHIJKLMNOPQRSTUVWXYZDEF".split("").map((l) => `${l}:\\`);
    return roots.map((r) => path.join(r, "My Drive")).filter((d) => fs.existsSync(d));
  }
  const cs = path.join(home, "Library", "CloudStorage");
  if (!fs.existsSync(cs)) return [];
  const out: string[] = [];
  for (const acct of fs.readdirSync(cs).filter((d) => d.startsWith("GoogleDrive-")).sort()) {
    const base = path.join(cs, acct);
    // "My Drive" is localised on some systems; take it if present, else the first folder that is not a shared/other view
    const kids = fs.readdirSync(base).filter((d) => !d.startsWith(".") && fs.statSync(path.join(base, d)).isDirectory());
    const mine = kids.find((d) => d === "My Drive") ?? kids.find((d) => !/^(Shared drives|Other computers|\.shortcut)/i.test(d));
    if (mine) out.push(path.join(base, mine));
  }
  return out;
}

export function deliveryRoot(override?: string, home = os.homedir(), platform: NodeJS.Platform = process.platform): { root: string; via: string } | null {
  const dir = override ?? process.env.FV_DELIVER_DIR;
  if (dir) return { root: path.resolve(dir.replace(/^~(?=$|\/)/, home)), via: override ? "--dir" : "FV_DELIVER_DIR" };
  const drive = findDriveRoots(home, platform)[0];
  return drive ? { root: drive, via: "Google Drive for desktop" } : null;
}

/** QA verdict from review/qa-report.md: number of failed checks, or null when there is no report. */
export function qaFails(id: string): number | null {
  const f = path.join(projectDir(id), "review", "qa-report.md");
  if (!fs.existsSync(f)) return null;
  const m = /\*\*(\d+) fail/.exec(fs.readFileSync(f, "utf8"));
  return m ? Number(m[1]) : null;
}

const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

function copyAtomic(src: string, dest: string): "copied" | "unchanged" {
  if (fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size && sha256File(dest) === sha256File(src)) return "unchanged";
  const tmp = path.join(path.dirname(dest), `.${path.basename(dest)}.partial`);
  fs.copyFileSync(src, tmp);
  fs.renameSync(tmp, dest);
  return "copied";
}

export function deliver(id: string, o: { dir?: string; force?: boolean; dryRun?: boolean; date?: string; video?: string } = {}): DeliverResult {
  const pdir = projectDir(id);
  // --video: the final MP4 when it was moved out of out/ (e.g. to the Desktop)
  const video = o.video ? path.resolve(o.video) : path.join(pdir, "out", `${id}-final.mp4`);
  if (!fs.existsSync(video)) throw new Error(`no final video at ${path.relative(process.cwd(), video)} — run fv render ${id} --quality final`);
  const fails = qaFails(id);
  if (!o.force && fails !== 0) throw new Error(fails === null ? `no QA report for ${id} — run fv qa ${id} (or pass --force)` : `QA has ${fails} fail(s) — fix them first (or pass --force)`);
  const target = deliveryRoot(o.dir);
  if (!target) throw new Error("no delivery folder: install Google Drive for desktop and sign in (google.com/drive/download), or set FV_DELIVER_DIR / pass --dir");
  if (!fs.existsSync(target.root)) throw new Error(`delivery folder does not exist: ${target.root}`);

  const { project } = loadProject(id);
  // one folder per page/account, not per visual style: FV_DELIVER_FOLDER, else the default brand's name ("Qwiklo Reels")
  let brandName = "FV";
  try {
    brandName = loadBrand("default").name || brandName;
  } catch {
    /* no default brand file */
  }
  const now = new Date();
  const date = o.date ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; // local date
  const folder = process.env.FV_DELIVER_FOLDER || `${safeName(brandName)} Reels`;
  const dir = path.join(target.root, folder, safeName(`${date} ${project.title || id}`));

  const items: Array<{ src: string; name: string }> = [{ src: video, name: `${id}.mp4` }];
  const coverDir = path.join(pdir, "out", "cover");
  if (fs.existsSync(coverDir)) {
    const cover = fs
      .readdirSync(coverDir)
      .filter((f) => f.endsWith(".png") && !/grid-crop|check/i.test(f))
      .sort()[0];
    if (cover) items.push({ src: path.join(coverDir, cover), name: "cover.png" });
  }
  const post = path.join(pdir, "post.md");
  if (fs.existsSync(post)) items.push({ src: post, name: "caption.txt" });
  const srt = path.join(pdir, "out", `${id}.srt`);
  if (fs.existsSync(srt)) items.push({ src: srt, name: `${id}.srt` });

  if (o.dryRun) return { dir, root: target.root, via: target.via, files: items.map((i) => ({ name: i.name, status: "copied" as const })) };
  fs.mkdirSync(dir, { recursive: true });
  const files = items.map((i) => ({ name: i.name, status: copyAtomic(i.src, path.join(dir, i.name)) }));
  // delivery log beside the project (what went where, when)
  const log = path.join(pdir, ".fv", "delivery.json");
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, JSON.stringify({ at: new Date().toISOString(), dir, via: target.via, files, videoSha256: sha256File(video) }, null, 2) + "\n");
  return { dir, root: target.root, via: target.via, files };
}
