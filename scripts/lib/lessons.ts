import fs from "node:fs";
import path from "node:path";
import { readJson, ROOT, writeJson } from "./util";

/**
 * Permanent design knowledge from user feedback and references.
 * references/knowledge/lessons.json (source of truth) → references/knowledge/LESSONS.md (generated).
 *  - scope "universal": a design preference that applies to every video (house rule)
 *  - scope "project":   feedback that only applies to one project (kept so it is not mistaken for a house rule)
 */
export const KNOWLEDGE_DIR = path.join(ROOT, "references", "knowledge");
const FILE = path.join(KNOWLEDGE_DIR, "lessons.json");

export type Lesson = {
  id: number;
  text: string;
  scope: "universal" | "project";
  project?: string;
  /** "feedback" (user said it), "reference:<slug>" (learned from a reference), "qa" (found in review) */
  source: string;
  tags: string[];
  at: string;
  /** superseded lessons stay for history but are excluded from retrieval */
  retired?: boolean;
};

export function readLessons(): Lesson[] {
  return fs.existsSync(FILE) ? readJson<{ lessons: Lesson[] }>(FILE).lessons : [];
}

function write(lessons: Lesson[]) {
  writeJson(FILE, { version: 1, lessons });
  const active = lessons.filter((l) => !l.retired);
  const line = (l: Lesson) => `- (#${l.id}) ${l.text}${l.tags.length ? ` — _${l.tags.join(", ")}_` : ""} <sub>${l.source}, ${l.at.slice(0, 10)}</sub>`;
  const projects = [...new Set(active.filter((l) => l.scope === "project").map((l) => l.project ?? "?"))].sort();
  const md = [
    "# Design lessons",
    "",
    "Generated from `lessons.json` by `fv lesson`. Universal lessons are house rules for every video; project lessons",
    "apply only to that project. Add with `fv lesson add \"…\" --scope universal|project [--project id] [--tags a,b]`.",
    "",
    "## Universal",
    "",
    ...active.filter((l) => l.scope === "universal").map(line),
    "",
    "## Project-specific",
    "",
    ...projects.flatMap((p) => [`### ${p}`, "", ...active.filter((l) => l.scope === "project" && l.project === p).map(line), ""]),
  ].join("\n");
  fs.writeFileSync(path.join(KNOWLEDGE_DIR, "LESSONS.md"), md + "\n");
}

export function addLesson(l: Omit<Lesson, "id" | "at">): Lesson {
  if (l.scope === "project" && !l.project) throw new Error("project-scoped lessons need --project <id>");
  const all = readLessons();
  const dup = all.find((x) => !x.retired && x.text.trim().toLowerCase() === l.text.trim().toLowerCase() && x.scope === l.scope && x.project === l.project);
  if (dup) return dup;
  const lesson: Lesson = { ...l, id: (all.at(-1)?.id ?? 0) + 1, at: new Date().toISOString() };
  write([...all, lesson]);
  return lesson;
}

export function retireLesson(id: number) {
  const all = readLessons();
  const l = all.find((x) => x.id === id);
  if (!l) throw new Error(`no lesson #${id}`);
  l.retired = true;
  write(all);
}

/** Lessons relevant to a project: all universal + that project's own. */
export function lessonsFor(project?: string): Lesson[] {
  return readLessons().filter((l) => !l.retired && (l.scope === "universal" || (project && l.project === project)));
}
