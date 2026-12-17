import React from "react";
import { AbsoluteFill, Sequence, staticFile, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import type { ResolvedProject } from "../storyboard/timeline";
import { speechActivity } from "../storyboard/timeline";
import { SceneProvider } from "../storyboard/SceneContext";
import { SceneTransition } from "../components/transitions/SceneTransition";
import { Camera } from "../animation/Camera";
import { CaptionTrack, type CaptionZone } from "../components/captions/CaptionTrack";
import { projectCaptionPreset } from "../components/captions/presets";
import { overlayRect } from "../components/captions/overlay-rects";
import { BrandHandle } from "../components/overlays/BrandHandle";
import { REFERENCE_THEME, THEMES } from "../themes/tokens";
import { resolveScene } from "../scenes/registry";
import { PresenterTrack } from "../components/characters/PresenterTrack";
import { SceneOverlays } from "../components/overlays/SceneOverlays";
import { BrandLookProvider, isLightColor, useSvgId, type BrandLookValue } from "../components/backgrounds/BrandLook";
import { getBrandStyle } from "../components/backgrounds/brandStyles";
import { StyleBackdrop, StyleFilter, StyleOrnaments } from "../components/backgrounds/StyleLayers";
import "../themes/fonts";

/** Workspace "look" controls: offset/scale/rotate and colour filters around a scene component. */
const SceneLook: React.FC<{ look: ResolvedProject["scenes"][number]["look"]; children: React.ReactNode }> = ({ look, children }) => {
  if (!look) return <>{children}</>;
  const l = look;
  const filters = [l.hue ? `hue-rotate(${l.hue}deg)` : "", l.saturate !== 1 ? `saturate(${l.saturate})` : "", l.brightness !== 1 ? `brightness(${l.brightness})` : "", l.contrast !== 1 ? `contrast(${l.contrast})` : ""].filter(Boolean).join(" ");
  return (
    <AbsoluteFill
      style={{
        transform: l.x || l.y || l.scale !== 1 || l.rotate ? `translate(${l.x}px, ${l.y}px) scale(${l.scale}) rotate(${l.rotate}deg)` : undefined,
        filter: filters || undefined,
        opacity: l.opacity,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export type ProductionProps = {
  project: ResolvedProject;
  /** render only this scene id (for scene-level preview renders) */
  onlyScene?: string | null;
  /** draw QA guides */
  debug?: boolean;
};

const dbToGain = (db: number) => Math.pow(10, db / 20);

/** Renders any resolved storyboard: scenes + transitions + camera + presenter + captions + audio. */
export const Production: React.FC<ProductionProps> = ({ project, debug = false }) => {
  const { fps, width } = useVideoConfig();
  const filterId = useSvgId("fvstyle");
  const brand = project.brandProfile;
  const baseTheme = THEMES[project.style] ?? REFERENCE_THEME;
  const theme = brand ? { ...baseTheme, color: { ...baseTheme.color, ...brand.colors } } : baseTheme;
  const captionPreset = projectCaptionPreset(project.captions, brand as Parameters<typeof projectCaptionPreset>[1]);
  const scenes = project.scenes;
  // brand drawing style (look.style): scene treatment + backdrop + ornaments; unset = studio (scenes drawn as built)
  const style = getBrandStyle(brand?.look?.style);
  const treatment = brand?.look ? style.treatment : "none";
  const look: BrandLookValue | null = brand?.look
    ? { background: brand.look.background, lines: brand.look.lines, paper: theme.color.bg, ink: theme.color.ink, accent: theme.color.accent, treatment }
    : null;
  // on a brand paper backdrop, captions default to the tone that reads on it (scenes can still override)
  const autoTone = look && (look.background !== "stage" || treatment !== "none") ? (isLightColor(look.paper) ? "light" : "dark") : undefined;

  const zones: CaptionZone[] = scenes.map((s) => ({
    startFrame: s.startFrame,
    endFrame: s.endFrame,
    hidden: s.captions.hidden,
    baselineY: s.captions.baselineY,
    tone: s.captions.tone ?? autoTone,
    protect: s.protect,
    timedProtect: (s.overlays ?? []).map((o) => overlayRect(o)),
  }));

  return (
    <BrandLookProvider value={look}>
    <AbsoluteFill style={{ backgroundColor: theme.color.bg }}>
      {look && treatment !== "none" ? (
        <>
          <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
            <defs>
              <StyleFilter id={filterId} treatment={treatment} look={look} scale={width / 1080} />
            </defs>
          </svg>
          <StyleBackdrop style={style} look={look} />
        </>
      ) : null}
      {scenes.map((s, i) => {
        const next = scenes[i + 1];
        const exitFrames = next ? next.transition.frames : 0;
        const dur = s.endFrame - s.startFrame + exitFrames;
        const Comp = resolveScene(project.id, s.component);
        return (
          <Sequence key={s.id} from={s.startFrame} durationInFrames={Math.max(1, dur)} name={`${s.index + 1}. ${s.id}`} premountFor={Math.round(fps * 0.5)}>
            <SceneProvider scene={s} project={project} theme={theme}>
              <SceneTransition enter={s.transition} exit={next?.transition} exitStart={s.endFrame - s.startFrame}>
                <Camera keys={s.camera.map((k) => ({ ...k, frame: k.frame - s.startFrame }))}>
                  <SceneLook look={s.look}>
                    {treatment !== "none" ? (
                      <AbsoluteFill style={{ filter: `url(#${filterId})` }} data-fv-treatment={treatment}>
                        <Comp props={s.props} />
                      </AbsoluteFill>
                    ) : (
                      <Comp props={s.props} />
                    )}
                  </SceneLook>
                  {s.overlays?.length ? <SceneOverlays overlays={s.overlays} sceneStart={s.startFrame} publicDir={project.publicDir} /> : null}
                </Camera>
              </SceneTransition>
            </SceneProvider>
          </Sequence>
        );
      })}

      {look && style.ornaments !== "none" ? <StyleOrnaments style={style} look={look} title={project.title} scenes={scenes} /> : null}

      {project.presenter ? <PresenterTrack presenter={project.presenter} words={project.words} /> : null}

      {project.captions.enabled && project.words.length ? (
        <CaptionTrack words={project.words} keywordIds={project.captions.keywords} keywordColors={project.captions.keywordColors} breaksBefore={project.captions.breaksBefore} preset={captionPreset} zones={zones} debug={debug} />
      ) : null}

      {brand?.handle ? <BrandHandle {...brand.handle} /> : null}

      {project.narration ? <Audio src={staticFile(project.narration.src)} volume={dbToGain(project.narration.gainDb)} /> : null}

      {project.music ? (
        <Audio
          src={staticFile(project.music.src)}
          loop
          volume={(f) => {
            // smoothed ducking: fraction of a ±6-frame window that is speech
            let sp = 0;
            for (let k = -6; k <= 6; k += 2) sp += speechActivity(project.words, f + k, fps, 0.25) ? 1 : 0;
            const speaking = sp / 7;
            const fadeIn = Math.min(1, f / (fps * 1.5));
            const fadeOut = Math.min(1, (project.durationInFrames - f) / (fps * 1.5));
            return dbToGain(project.music!.gainDb + speaking * project.music!.duckDb) * fadeIn * Math.max(0, fadeOut);
          }}
        />
      ) : null}

      {project.sfx.map((e, i) => {
        const len = e.endFrame !== null ? e.endFrame - e.frame : undefined;
        return (
          <Sequence key={`sfx-${i}`} from={e.frame} durationInFrames={len} name={`sfx ${e.sound}`} layout="none">
            <Audio
              src={staticFile(e.src)}
              loop={e.loop}
              volume={(f) => {
                const fin = e.fadeInFrames > 0 ? Math.min(1, f / e.fadeInFrames) : 1;
                const fout = len !== undefined && e.fadeOutFrames > 0 ? Math.max(0, Math.min(1, (len - f) / e.fadeOutFrames)) : 1;
                return dbToGain(e.gainDb) * fin * fout;
              }}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
    </BrandLookProvider>
  );
};
