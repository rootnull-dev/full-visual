/**
 * Brand logo library (`fv logo …`). Real product/app logos for scenes that name a product (GitHub, Claude, ChatGPT,
 * Gmail …), fetched once from the free Iconify API and vendored in public/logos/<slug>.svg with a manifest entry
 * (source set, licence, date). Scenes draw them with <Logo name="slug"/> (src/components/brand/Logo.tsx).
 *
 * Sets, in order of preference (all free to redistribute as files):
 *   logos         SVG Logos by Gil Barbara — CC0-1.0, full-colour marks
 *   simple-icons  Simple Icons — CC0-1.0, one-colour marks (pass --color to tint)
 *   devicon       Devicon — MIT, developer tools
 *   --url         not in any set: the SVG from the product's own website (set "official-site", licence "owner-trademark")
 * The marks themselves stay trademarks of their owners: use them unaltered, only to identify the product the video
 * talks about (nominative use), never as our brand or to imply endorsement.
 */
import fs from "node:fs";
import path from "node:path";
import { c, PUBLIC_DIR, ROOT } from "./util";

export const LOGO_DIR = path.join(PUBLIC_DIR, "logos");
export const LOGO_MANIFEST = path.join(LOGO_DIR, "manifest.json");
const API = "https://api.iconify.design";
const SETS = ["logos", "simple-icons", "devicon", "thesvg-color"] as const;
const LICENSES: Record<string, { spdx: string; url: string }> = {
  logos: { spdx: "CC0-1.0", url: "https://github.com/gilbarbara/logos" },
  "simple-icons": { spdx: "CC0-1.0", url: "https://github.com/simple-icons/simple-icons" },
  devicon: { spdx: "MIT", url: "https://github.com/devicons/devicon" },
  "thesvg-color": { spdx: "MIT", url: "https://github.com/glincker/thesvg" },
};

export type LogoEntry = { slug: string; id: string; set: string; license: string; source: string; fetched: string; color?: string; note?: string };
type Manifest = { $comment: string; logos: Record<string, LogoEntry> };

export function readLogoManifest(): Manifest {
  if (!fs.existsSync(LOGO_MANIFEST))
    return { $comment: "Brand logos for scenes (fv logo add). Files: CC0/MIT icon sets via Iconify; marks are trademarks of their owners — nominative use only, unaltered.", logos: {} };
  return JSON.parse(fs.readFileSync(LOGO_MANIFEST, "utf8"));
}
function writeLogoManifest(m: Manifest) {
  fs.mkdirSync(LOGO_DIR, { recursive: true });
  const sorted = Object.fromEntries(Object.entries(m.logos).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(LOGO_MANIFEST, JSON.stringify({ ...m, logos: sorted }, null, 2) + "\n");
}

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function searchLogos(q: string, limit = 40): Promise<string[]> {
  const res = await fetch(`${API}/search?query=${encodeURIComponent(q)}&limit=${limit}&prefixes=${SETS.join(",")}`);
  if (!res.ok) throw new Error(`Iconify search failed: HTTP ${res.status}`);
  const icons = ((await res.json()) as { icons?: string[] }).icons ?? [];
  const rank = (id: string) => SETS.indexOf(id.split(":")[0] as (typeof SETS)[number]);
  return icons.filter((id) => rank(id) >= 0).sort((a, b) => rank(a) - rank(b));
}

/** best icon id for a slug: the mark (`-icon`) in the colour set first, then the plain name, then one-colour sets */
export function pickLogo(slug: string, found: string[]): string | undefined {
  const prefs = [`logos:${slug}-icon`, `logos:${slug}`, `simple-icons:${slug}`, `devicon:${slug}`, `devicon:${slug}-plain`];
  for (const p of prefs) if (found.includes(p)) return p;
  return found[0];
}

export async function addLogo(slugIn: string, opts: { id?: string; url?: string; color?: string; force?: boolean; note?: string } = {}): Promise<LogoEntry> {
  const slug = slugify(slugIn);
  const m = readLogoManifest();
  if (m.logos[slug] && !opts.force && !opts.id && !opts.url) return m.logos[slug];
  if (opts.url) {
    // product not in the free sets: take the mark from the product's OWN site (its favicon/press SVG), nominative use only
    if (!/^https:\/\/[^/]+\/.+\.svg(\?.*)?$/i.test(opts.url)) throw new Error("--url must be an https link to an .svg on the product's own site");
    const r = await fetch(opts.url);
    const raw = r.ok ? await r.text() : "";
    if (!raw.trim().startsWith("<svg") || /<script|\son\w+=|<foreignObject|href="(?!#|data:image\/(png|jpeg|webp);base64,)/i.test(raw)) throw new Error(`bad or unsafe SVG at ${opts.url} (HTTP ${r.status})`);
    fs.mkdirSync(LOGO_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOGO_DIR, `${slug}.svg`), raw.replace(/\swidth="[^"]*"/, "").replace(/\sheight="[^"]*"/, ""));
    const e: LogoEntry = { slug, id: `site:${new URL(opts.url).hostname}`, set: "official-site", license: "owner-trademark", source: opts.url, fetched: new Date().toISOString().slice(0, 10), note: opts.note ?? "from the product's own website; trademark of its owner, nominative use only, unaltered" };
    m.logos[slug] = e;
    writeLogoManifest(m);
    return e;
  }
  let id = opts.id;
  if (!id) {
    const found = await searchLogos(slugIn);
    id = pickLogo(slug, found);
    if (!id) throw new Error(`no logo found for "${slugIn}" — try fv logo search "${slugIn}" and pass --id set:name`);
  }
  const [set, name] = id.split(":");
  if (!LICENSES[set]) throw new Error(`"${set}" is not an approved logo set (${SETS.join(", ")})`);
  const url = `${API}/${set}/${name}.svg${opts.color ? `?color=${encodeURIComponent(opts.color)}` : ""}`;
  const res = await fetch(url);
  const svg = res.ok ? await res.text() : "";
  if (!svg.trim().startsWith("<svg") || /<script|on\w+=/i.test(svg)) throw new Error(`bad SVG for ${id} (HTTP ${res.status})`);
  fs.mkdirSync(LOGO_DIR, { recursive: true });
  // drop the 1em sizing so the file scales to whatever box the scene gives it
  fs.writeFileSync(path.join(LOGO_DIR, `${slug}.svg`), svg.replace(/\swidth="[^"]*"/, "").replace(/\sheight="[^"]*"/, ""));
  const entry: LogoEntry = { slug, id, set, license: LICENSES[set].spdx, source: LICENSES[set].url, fetched: new Date().toISOString().slice(0, 10), ...(opts.color ? { color: opts.color } : {}), ...(opts.note ? { note: opts.note } : {}) };
  m.logos[slug] = entry;
  writeLogoManifest(m);
  return entry;
}

/** logo names used by a project's scenes: <Logo name="x"> */
export function logosUsedBy(projectId: string): string[] {
  const dir = path.join(ROOT, "projects", projectId, "scenes");
  if (!fs.existsSync(dir)) return [];
  const names = new Set<string>();
  for (const f of fs.readdirSync(dir).filter((x) => /\.tsx?$/.test(x))) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    for (const mm of src.matchAll(/<Logo\b[^>]*\bname=["']([a-z0-9-]+)["']/g)) names.add(mm[1]);
  }
  return [...names].sort();
}

export async function logoCommand(argv: string[], flags: Record<string, string | boolean>) {
  const [sub, ...rest] = argv;
  switch (sub) {
    case "search": {
      const q = rest.join(" ");
      if (!q) throw new Error('usage: fv logo search "<name>"');
      const found = await searchLogos(q);
      if (!found.length) console.log(c.yellow("no matches in logos / simple-icons / devicon / thesvg-color"));
      for (const id of found.slice(0, 20)) console.log(`  ${id}  ${c.dim(`${API}/${id.replace(":", "/")}.svg`)}`);
      break;
    }
    case "add": {
      if (!rest.length) throw new Error('usage: fv logo add <name> [more names…] [--id set:name | --url https://product-site/logo.svg] [--color "#hex"] [--force]');
      for (const name of rest) {
        const e = await addLogo(name, { id: flags.id as string | undefined, url: flags.url as string | undefined, color: flags.color as string | undefined, force: Boolean(flags.force), note: flags.note as string | undefined });
        console.log(c.green(`✔ ${e.slug}`), c.dim(`${e.id} · ${e.license} → public/logos/${e.slug}.svg`));
      }
      break;
    }
    case "list": {
      const m = readLogoManifest();
      for (const e of Object.values(m.logos)) console.log(`  ${e.slug.padEnd(18)} ${e.id.padEnd(30)} ${c.dim(e.license)}`);
      console.log(c.dim(`${Object.keys(m.logos).length} logos in public/logos`));
      break;
    }
    case "check": {
      const id = rest[0];
      if (!id) throw new Error("usage: fv logo check <project>");
      const have = readLogoManifest().logos;
      const used = logosUsedBy(id);
      const missing = used.filter((n) => !have[n] || !fs.existsSync(path.join(LOGO_DIR, `${n}.svg`)));
      console.log(`${id}: ${used.length} logo(s) used${used.length ? ` (${used.join(", ")})` : ""}`);
      if (missing.length) {
        console.log(c.red(`✖ missing: ${missing.join(", ")} — run fv logo add ${missing.join(" ")}`));
        process.exitCode = 1;
      } else console.log(c.green("✔ all logos present"));
      break;
    }
    default:
      throw new Error("fv logo search <q> | add <name…> [--id set:name | --url <svg on the product's own site>] [--color #hex] | list | check <project>");
  }
}
