import { z } from "zod";

/**
 * Sprite character manifest: public/characters/<id>/character.json (written by tools/python/cut_sprites.py).
 * Each pose is a pre-drawn transparent PNG, anchored bottom-centre with heads aligned across poses.
 * Expressions are baked into the art, so a storyboard's `expression` is ignored for sprite characters.
 */
const PoseName = z.enum(["idle", "wave", "point-up", "point-side", "open-palm", "shrug", "think", "hold-card"]);

export const CharacterSchema = z.object({
  type: z.literal("sprite"),
  name: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
  anchor: z.literal("bottom-center").default("bottom-center"),
  poses: z.partialRecord(
    PoseName,
    z.object({
      file: z.string(),
      expression: z.string().nullish(),
      cardText: z.string().optional(),
      /** image side of the gesturing hand; the presenter mirrors the pose so the gesture faces the content */
      gesture: z.enum(["left", "right"]).optional(),
      /** pose art contains text (e.g. a card): never mirrored */
      textBaked: z.boolean().optional(),
    }),
  ),
  source: z.string().optional(),
  license: z.string().optional(),
});
export type Character = z.infer<typeof CharacterSchema>;
