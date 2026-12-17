import React from "react";
import { Field, NumIn, Select, Toggle, TextIn } from "./ui";
import { DEFAULT_AUDIO_PREFS } from "../../src/schemas/audio";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

const INTENSITY = [
  { value: "off", label: "Off — narration only" },
  { value: "minimal", label: "Minimal (≈ 12/min)" },
  { value: "balanced", label: "Balanced (≈ 24/min)" },
  { value: "rich", label: "Rich (≈ 36/min)" },
];
const TRANSITIONS = [
  { value: "whoosh", label: "Whoosh (by transition type)" },
  { value: "swish", label: "Swish (fast, short)" },
  { value: "soft", label: "Soft (gentle air)" },
  { value: "none", label: "None" },
];
const LEVEL_KEYS = ["transition", "ui", "impact", "mechanical", "data", "typing", "build"] as const;

/** Brand sound preferences (brand.audio): used by `fv audio plan` / the Auto-plan button and the mixer. */
export const SoundPrefsCard: React.FC<{ draft: Raw; set: (fn: (b: Raw) => void) => void }> = ({ draft, set }) => {
  const a = draft.audio ?? {};
  const d = DEFAULT_AUDIO_PREFS;
  const put = (fn: (au: Raw) => void) =>
    set((b) => {
      b.audio ??= {};
      fn(b.audio);
      // drop empty objects so the brand file stays minimal
      for (const k of Object.keys(b.audio)) if (b.audio[k] && typeof b.audio[k] === "object" && !Object.keys(b.audio[k]).length) delete b.audio[k];
      if (!Object.keys(b.audio).length) delete b.audio;
    });
  return (
    <div className="card">
      <h4>Sound</h4>
      <div className="grid4">
        <Field label="Sound design" hint="how many event sounds">
          <Select value={a.intensity ?? d.intensity} options={INTENSITY} onChange={(v) => put((x) => void (x.intensity = v))} />
        </Field>
        <Field label="Transition sounds">
          <Select value={a.transitions ?? d.transitions} options={TRANSITIONS} onChange={(v) => put((x) => void (x.transitions = v))} />
        </Field>
        <Field label="Room tone" hint="quiet bed between words">
          <Toggle value={a.ambience?.enabled ?? d.ambience.enabled} onChange={(v) => put((x) => void ((x.ambience ??= {}).enabled = v))} />
        </Field>
        <Field label="Room tone level" hint="LU under the voice">
          <NumIn value={a.ambience?.gainDb ?? d.ambience.gainDb} min={-60} max={-10} step={1} slider onChange={(v) => put((x) => void ((x.ambience ??= {}).gainDb = v))} />
        </Field>
        <Field label="Music bed">
          <Toggle value={a.music?.enabled ?? d.music.enabled} onChange={(v) => put((x) => void ((x.music ??= {}).enabled = v))} />
        </Field>
        <Field label="Music style" hint="library tag, e.g. ambient">
          <TextIn value={a.music?.style ?? d.music.style} onChange={(v) => put((x) => void ((x.music ??= {}).style = v || undefined))} />
        </Field>
        <Field label="Music level" hint="LU under the voice">
          <NumIn value={a.music?.gainDb ?? d.music.gainDb} min={-40} max={-6} step={1} slider onChange={(v) => put((x) => void ((x.music ??= {}).gainDb = v))} />
        </Field>
        <Field label="Music ducking" hint="dB while speaking">
          <NumIn value={a.music?.duckDb ?? d.music.duckDb} min={-24} max={0} step={1} slider onChange={(v) => put((x) => void ((x.music ??= {}).duckDb = v))} />
        </Field>
        <Field label="Voice clarity" hint="HPF, de-mud, presence, gentle comp">
          <Toggle value={a.narration?.clarity ?? d.narration.clarity} onChange={(v) => put((x) => void ((x.narration ??= {}).clarity = v))} />
        </Field>
        <Field label="Loudness target" hint="LUFS">
          <NumIn value={a.loudnessLufs ?? d.loudnessLufs} min={-24} max={-9} step={0.5} onChange={(v) => put((x) => void (x.loudnessLufs = v))} />
        </Field>
        <Field label="Openverse recordings" hint="planner may suggest them">
          <Toggle value={a.sources?.openverse ?? d.sources.openverse} onChange={(v) => put((x) => void ((x.sources ??= {}).openverse = v))} />
        </Field>
      </div>
      <details>
        <summary className="small">Levels per family (peak, dB relative to the voice)</summary>
        <div className="grid4">
          {LEVEL_KEYS.map((k) => (
            <Field key={k} label={k}>
              <NumIn value={a.levels?.[k] ?? d.levels[k]} min={-20} max={12} step={0.5} onChange={(v) => put((x) => void ((x.levels ??= {})[k] = v))} />
            </Field>
          ))}
        </div>
      </details>
      <p className="small muted">Used by Auto-plan (project → Audio) and every audio mix. Changing sound never re-renders the picture: “Remix audio” swaps the audio track of the last render.</p>
    </div>
  );
};
