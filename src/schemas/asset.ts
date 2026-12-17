import { z } from "zod";

/**
 * Permanent asset library entry (`assets/library/<kind>/<id>/asset.json`).
 * One file per asset: provenance, licence, files with checksums, thumbnail, semantic tags, materials, parts and the
 * animations that were approved with it. The library index (`assets/library/index.json`) is regenerated from these.
 */
export const ASSET_KINDS = ["model", "hdri", "texture", "material", "icon", "svg", "clip"] as const;
export const AssetKindSchema = z.enum(ASSET_KINDS);
export type AssetKind = z.infer<typeof AssetKindSchema>;

export const PROVIDERS = ["local", "polyhaven", "sketchfab", "simready", "iconify", "svgrepo", "procedural", "generated"] as const;
export const ProviderIdSchema = z.enum(PROVIDERS);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const LicenseSchema = z.object({
  /** SPDX-style id: CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0, CC-BY-NC-4.0, MIT, Apache-2.0, original, unknown … */
  id: z.string().min(1),
  url: z.string().optional(),
  /** exact credit line when attribution is required */
  attribution: z.string().optional(),
  notes: z.string().optional(),
});
export type License = z.infer<typeof LicenseSchema>;

export const AssetFileSchema = z.object({
  /** path relative to the asset folder */
  path: z.string().min(1),
  role: z.enum(["main", "texture", "proxy", "thumbnail", "preview", "other"]).default("main"),
  format: z.string().optional(),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** binaries are git-ignored; this is where to get them again */
  url: z.string().optional(),
});
export type AssetFile = z.infer<typeof AssetFileSchema>;

export const ApprovedAnimationSchema = z.object({
  preset: z.string().min(1),
  project: z.string(),
  scene: z.string(),
  status: z.enum(["draft", "approved"]).default("draft"),
  params: z.record(z.string(), z.unknown()).default({}),
  at: z.string(),
  note: z.string().optional(),
});
export type ApprovedAnimation = z.infer<typeof ApprovedAnimationSchema>;

export const AssetSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  kind: AssetKindSchema,
  title: z.string(),
  description: z.string().optional(),
  tags: z.array(z.string()).default([]),
  categories: z.array(z.string()).default([]),
  source: z.object({
    provider: ProviderIdSchema,
    url: z.string().optional(),
    providerId: z.string().optional(),
    authors: z.array(z.string()).default([]),
    retrievedAt: z.string().optional(),
    /** paid generation only: what was spent and who approved it */
    cost: z.string().optional(),
    prompt: z.string().optional(),
  }),
  license: LicenseSchema,
  files: z.array(AssetFileSchema).default([]),
  thumbnail: z.string().optional(),
  materials: z.array(z.string()).default([]),
  /** separable parts (models): names as they appear after import, used by exploded views and callouts */
  parts: z.array(z.object({ name: z.string(), label: z.string().optional(), vertices: z.number().int().optional() })).default([]),
  /** metres, after import (x, y, z) */
  dimensions: z.tuple([z.number(), z.number(), z.number()]).optional(),
  stats: z.object({ polycount: z.number().optional(), triangles: z.number().optional() }).default({}),
  animations: z.array(ApprovedAnimationSchema).default([]),
});
export type Asset = z.infer<typeof AssetSchema>;
export type AssetInput = z.input<typeof AssetSchema>;
