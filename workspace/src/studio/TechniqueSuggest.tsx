import React, { useEffect, useState } from "react";
import { api } from "../api";
import type { Ctx } from "../ProjectView";
import { Badge } from "../ui";
import { TechniqueDemo, demoFor } from "../LibraryPage";

type Hit = { id: string; name: string; category: string; status: string; whenToUse: string; usage?: string; plan: string; refs: Array<{ slug: string }> };

/**
 * Creative-direction helper: searches the learned technique index with the scene's own direction text and
 * narration, and lets the user preview a technique live or queue it for the agent (which edits the real scene code).
 */
export const TechniqueSuggest: React.FC<{ ctx: Ctx; sceneId: string; text: string; locked: boolean }> = ({ ctx, sceneId, text, locked }) => {
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const q = text.trim();
    if (!q) return setHits([]);
    const h = setTimeout(() => {
      api<Hit[]>("GET", `/api/library/search?q=${encodeURIComponent(q.slice(0, 600))}&limit=5`).then(setHits, () => setHits([]));
    }, 400);
    return () => clearTimeout(h);
  }, [text]);
  const ask = async (t: Hit) => {
    const how = t.usage ? `Use: ${t.usage}` : `Not built yet — plan: ${t.plan}`;
    try {
      await api("POST", `/api/projects/${ctx.id}/requests`, { scene: sceneId, text: `Apply technique \`${t.id}\` (${t.name}) to scene "${sceneId}". ${how} See references/library/TECHNIQUES.md and DESIGN-RULES.md; keep events pinned to words.` });
      ctx.notify(`Queued “${t.name}” for the agent`);
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    }
  };
  return (
    <div className="dir-block suggest">
      <div className="dir-k">Learned techniques that fit</div>
      <div className="dir-v">
        {hits === null ? (
          <span className="muted small">searching…</span>
        ) : !hits.length ? (
          <span className="muted small">Write the visual concept above to get suggestions from the reference library.</span>
        ) : (
          hits.map((t) => {
            const demo = demoFor(t.id);
            return (
              <div key={t.id}>
                <div className="suggest-item">
                  <span className={`sdot ${t.status}`} />
                  <div>
                    <b>{t.name}</b> <Badge kind={t.status === "have" ? "ok" : t.status === "partial" ? "warn" : "err"}>{t.status}</Badge>
                    <div className="small">{t.whenToUse}</div>
                  </div>
                  <div className="row tight">
                    {demo ? (
                      <button className="small" onClick={() => setOpen(open === t.id ? null : t.id)}>
                        {open === t.id ? "hide" : "Preview"}
                      </button>
                    ) : null}
                    <button className="small" disabled={locked} title={locked ? "scene is approved and locked" : "queue for the agent"} onClick={() => ask(t)}>
                      apply…
                    </button>
                  </div>
                </div>
                {open === t.id && demo ? <TechniqueDemo demo={demo.id} width={180} /> : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
