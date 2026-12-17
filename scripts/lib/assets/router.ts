import type { Asset, AssetKind, ProviderId } from "../../../src/schemas/asset";
import { licenseAllows } from "./licenses";
import { searchAssets, tokenize } from "./library";

/**
 * Asset router. Priority (the user's rule):
 *   1 local      — an asset already in the library
 *   2 external   — a licensed asset from a free provider (Poly Haven first; CC0 preferred)
 *   3 customise  — adapt a near-match from the library (recolour, re-material, cut, re-arrange)
 *   4 procedural — build it (Three.js components, Blender procedural recipes, SVG)
 *   5 generate   — AI generation: PAID, always `needs-approval`; the router never runs it
 * The router only decides. Downloads need the user's OK (`fv asset fetch … --confirm-download`); generation needs
 * explicit approval and `--allow-paid`.
 */
export type AssetNeed = {
  query: string;
  kind: AssetKind;
  /** video may be monetised (default true) */
  commercial?: boolean;
  /** the animation changes the asset (explode, cut, recolour) */
  modify?: boolean;
  /** exploded views need separable parts */
  needsParts?: boolean;
};

export type Tier = "local" | "external" | "customise" | "procedural" | "generate";
export type StepStatus = "ready" | "needs-download" | "needs-approval" | "manual" | "unavailable";

export type Candidate = { id: string; title: string; provider: ProviderId | string; license: string; score: number; coverage: number; url?: string; note?: string };
export type RouteStep = { tier: Tier; provider: string; status: StepStatus; action: string; reason: string; candidates: Candidate[] };
export type RouteResult = { need: AssetNeed; decision: RouteStep | null; steps: RouteStep[] };

export interface ExternalProvider {
  id: string;
  kinds: AssetKind[];
  /** "search" = can search/fetch from here; "manual" = a person must browse, check the licence and import */
  mode: "search" | "manual";
  /** licence every result carries, when the provider has one licence (Poly Haven: CC0-1.0) */
  license?: string;
  requiresAccount?: boolean;
  note: string;
  search?: (need: AssetNeed) => Promise<Candidate[]>;
}

export type ProceduralRecipe = { id: string; engine: "three" | "blender" | "remotion"; kinds: AssetKind[]; keywords: string[]; description: string };
export type Generator = { id: string; kinds: AssetKind[]; paid: true; keyEnv: string; note: string };

export type RouterContext = {
  assets: Asset[];
  external: ExternalProvider[];
  procedural: ProceduralRecipe[];
  generators: Generator[];
  env?: Record<string, string | undefined>;
};

/** a local hit counts as "the asset" when it covers this share of the query words */
export const STRONG_COVERAGE = 0.6;

/** words that describe the shot, not the object ("exploded walkman" → walkman) */
export const SHOT_WORDS = new Set(["exploded", "explode", "explosion", "cutaway", "cut", "view", "reveal", "animation", "animated", "rotating", "turntable", "orbit", "cinematic", "realistic", "photoreal", "closeup", "close", "up", "shot", "render", "inside", "teardown"]);
export const objectQuery = (q: string) => tokenize(q).filter((w) => !SHOT_WORDS.has(w)).join(" ");

export async function routeAsset(input: AssetNeed, ctx: RouterContext): Promise<RouteResult> {
  const need = { ...input, query: objectQuery(input.query) || input.query };
  const steps: RouteStep[] = [];
  const lic = (id: string) => licenseAllows(id, { commercial: need.commercial, modify: need.modify });

  // 1 local
  const local = searchAssets(need.query, { kind: need.kind, assets: ctx.assets })
    .filter((h) => lic(h.item.license.id).ok)
    .filter((h) => !need.needsParts || h.item.parts.length >= 2 || h.item.parts.length === 0);
  const strong = local.filter((h) => h.coverage >= STRONG_COVERAGE);
  const toCand = (h: (typeof local)[number]): Candidate => ({
    id: h.item.id,
    title: h.item.title,
    provider: h.item.source.provider,
    license: h.item.license.id,
    score: h.score,
    coverage: +h.coverage.toFixed(2),
    note: h.item.animations.length ? `approved animations: ${h.item.animations.map((a) => a.preset).join(", ")}` : undefined,
  });
  steps.push({
    tier: "local",
    provider: "library",
    status: strong.length ? "ready" : "unavailable",
    action: strong.length ? `use library asset "${strong[0].item.id}"` : "no library asset covers the need",
    reason: strong.length ? `covers ${Math.round(strong[0].coverage * 100)}% of the query; licence ${strong[0].item.license.id}` : `${local.length} weak matches`,
    candidates: strong.slice(0, 5).map(toCand),
  });

  // 2 external
  for (const p of ctx.external.filter((x) => x.kinds.includes(need.kind))) {
    if (p.license && !lic(p.license).ok) {
      steps.push({ tier: "external", provider: p.id, status: "unavailable", action: "skip", reason: `licence ${p.license}: ${lic(p.license).reason}`, candidates: [] });
      continue;
    }
    if (p.mode === "manual" || !p.search) {
      steps.push({ tier: "external", provider: p.id, status: "manual", action: `browse ${p.id} by hand, check the per-asset licence, then \`fv asset add\``, reason: p.note, candidates: [] });
      continue;
    }
    let found: Candidate[] = [];
    try {
      found = (await p.search(need)).filter((c) => lic(c.license).ok);
    } catch (e) {
      steps.push({ tier: "external", provider: p.id, status: "unavailable", action: "search failed", reason: (e as Error).message, candidates: [] });
      continue;
    }
    const good = found.filter((c) => c.coverage >= STRONG_COVERAGE);
    steps.push({
      tier: "external",
      provider: p.id,
      status: good.length ? "needs-download" : "unavailable",
      action: good.length ? `download "${good[0].id}" from ${p.id} (ask the user first: source, size, licence)` : `nothing on ${p.id} covers the need`,
      reason: good.length ? `${p.note}` : `${found.length} weak matches`,
      candidates: (good.length ? good : found).slice(0, 5),
    });
  }

  // 3 customise a near match
  const near = local.filter((h) => h.coverage < STRONG_COVERAGE && h.coverage > 0 && licenseAllows(h.item.license.id, { commercial: need.commercial, modify: true }).ok);
  steps.push({
    tier: "customise",
    provider: "library",
    status: near.length ? "ready" : "unavailable",
    action: near.length ? `adapt "${near[0].item.id}" (materials, colour, parts, cutaway)` : "no near match to adapt",
    reason: near.length ? `partial match (${near[0].matched.join(", ")}); licence allows modification` : "",
    candidates: near.slice(0, 5).map(toCand),
  });

  // 4 procedural
  const q = new Set(tokenize(need.query));
  const recipes = ctx.procedural
    .filter((r) => r.kinds.includes(need.kind))
    .map((r) => ({ r, hits: r.keywords.filter((k) => q.has(k)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  steps.push({
    tier: "procedural",
    provider: recipes[0]?.r.engine ?? "none",
    status: recipes.length ? "ready" : "unavailable",
    action: recipes.length ? `build with ${recipes[0].r.id} (${recipes[0].r.engine})` : "no procedural recipe matches; model it in Blender by hand or via Blender MCP",
    reason: recipes[0]?.r.description ?? "",
    candidates: recipes.map(({ r, hits }) => ({ id: r.id, title: r.description, provider: r.engine, license: "original", score: hits, coverage: hits / Math.max(1, q.size) })),
  });

  // 5 generate (paid — never automatic)
  for (const g of ctx.generators.filter((x) => x.kinds.includes(need.kind))) {
    const hasKey = Boolean(ctx.env?.[g.keyEnv]);
    steps.push({
      tier: "generate",
      provider: g.id,
      status: hasKey ? "needs-approval" : "unavailable",
      action: hasKey ? `PAID: ask the user before generating with ${g.id} (--allow-paid)` : `${g.keyEnv} not set`,
      reason: g.note,
      candidates: [],
    });
  }

  const order: Tier[] = ["local", "external", "customise", "procedural", "generate"];
  const usable = (s: RouteStep) => s.status === "ready" || s.status === "needs-download" || s.status === "needs-approval";
  const decision = order.map((t) => steps.find((s) => s.tier === t && usable(s))).find(Boolean) ?? null;
  return { need, decision, steps };
}

/* ------------------------------------------------------------------ default registry */

export const PROCEDURAL_RECIPES: ProceduralRecipe[] = [
  { id: "Keyboard3D", engine: "three", kinds: ["model"], keywords: ["keyboard", "key", "keycap", "switch"], description: "procedural compact keyboard (src/components/three-dimensional/Keyboard3D.tsx)" },
  { id: "Headphones3D", engine: "three", kinds: ["model"], keywords: ["headphone", "earcup", "headset", "audio"], description: "procedural headphones (src/components/three-dimensional/Headphones3D.tsx)" },
  { id: "ExplodedStack", engine: "remotion", kinds: ["model"], keywords: ["stack", "layer", "layers", "pcb", "board", "chip"], description: "isometric exploded layer stack (src/components/objects/ExplodedStack.tsx)" },
  { id: "blender:earbud", engine: "blender", kinds: ["model"], keywords: ["earbud", "earphone", "in-ear", "iem", "tws"], description: "Blender procedural in-ear earbud with separate parts (tools/blender/procedural/earbud.py → library asset earbud-generic)" },
];

export const GENERATORS: Generator[] = [
  { id: "fal", kinds: ["model", "texture", "hdri", "clip"], paid: true, keyEnv: "FAL_KEY", note: "image/3D/video generation; billed per call" },
];

export const MANUAL_PROVIDERS: ExternalProvider[] = [
  { id: "sketchfab", kinds: ["model"], mode: "manual", requiresAccount: true, note: "per-model licence (CC BY, CC BY-NC, Standard/Editorial store licences); download needs a Sketchfab account" },
  { id: "simready", kinds: ["model"], mode: "manual", license: "CC-BY-4.0", note: "NVIDIA SimReady (huggingface.co/datasets/nvidia/simready-assets, CC BY 4.0): OpenUSD; credit NVIDIA; import with Blender's USD importer" },
  { id: "iconify", kinds: ["icon", "svg"], mode: "manual", note: "per icon-set licence (MIT, Apache-2.0, CC BY …); use the better-icons skill and record the set's licence" },
  { id: "svgrepo", kinds: ["svg", "icon"], mode: "manual", note: "per-icon licence on each page (some need attribution); no bulk download" },
];
