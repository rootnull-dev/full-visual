import React from "react";
import { Composition } from "remotion";
import { Production, type ProductionProps } from "./compositions/Production";
import { PROJECTS } from "./generated/projects";
import { ComponentGallery } from "./compositions/ComponentGallery";
import { PresenterSheet } from "./compositions/PresenterSheet";
import { Cover, COVER_DEFAULTS, type CoverProps } from "./compositions/Cover";
import { DEMO_FRAMES, TECHNIQUE_DEMOS, TechniqueGallery } from "./compositions/TechniqueGallery";

/** Every staged project (fv stage <id>) becomes a composition with the same id. */
export const Root: React.FC = () => (
  <>
    {PROJECTS.map((p) => (
      <Composition
        key={p.id}
        id={p.id}
        component={Production as unknown as React.FC<Record<string, unknown>>}
        width={p.width}
        height={p.height}
        fps={p.fps}
        durationInFrames={p.durationInFrames}
        defaultProps={{ project: p, debug: false }}
      />
    ))}
    <Composition id="component-gallery" component={ComponentGallery} width={1080} height={1920} fps={30} durationInFrames={240} />
    <Composition
      id="technique-gallery"
      component={TechniqueGallery as unknown as React.FC<Record<string, unknown>>}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={DEMO_FRAMES * TECHNIQUE_DEMOS.length}
      defaultProps={{ demo: "all" }}
      calculateMetadata={({ props }) => ({ durationInFrames: props.demo && props.demo !== "all" ? DEMO_FRAMES : DEMO_FRAMES * TECHNIQUE_DEMOS.length })}
    />
    <Composition
      id="cover"
      component={Cover as unknown as React.FC<Record<string, unknown>>}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={1}
      defaultProps={COVER_DEFAULTS as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const p = PROJECTS.find((x) => x.id === (props as unknown as CoverProps).projectId);
        return p ? { width: p.width, height: p.height, fps: p.fps, durationInFrames: p.durationInFrames } : {};
      }}
    />
    <Composition id="presenter-sheet" component={PresenterSheet} width={1920} height={1080} fps={30} durationInFrames={120} />
  </>
);
