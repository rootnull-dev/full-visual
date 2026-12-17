import { loadFont } from "@remotion/fonts";
import { useEffect, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";

/**
 * Vendored OFL fonts (public/fonts, see THIRD_PARTY.md). Loaded once per bundle; rendering is
 * blocked (delayRender) until both faces are ready so text measurement is accurate.
 */
export const FONT_SANS = "Google Sans";
export const FONT_MONO = "JetBrains Mono";
export const FONT_SERIF = "Instrument Serif";

let fontsReady = false;
const listeners = new Set<() => void>();

const handle = typeof window !== "undefined" ? delayRender("Loading fonts", { timeoutInMilliseconds: 60000 }) : null;

if (typeof window !== "undefined") {
  Promise.all([
    loadFont({ family: FONT_SANS, url: staticFile("fonts/GoogleSans-Variable.ttf"), weight: "100 900", format: "truetype" }),
    loadFont({ family: FONT_MONO, url: staticFile("fonts/JetBrainsMono-Variable.ttf"), weight: "100 800", format: "truetype" }),
    loadFont({ family: FONT_SERIF, url: staticFile("fonts/InstrumentSerif-Regular.ttf"), weight: "400", style: "normal", format: "truetype" }),
    loadFont({ family: FONT_SERIF, url: staticFile("fonts/InstrumentSerif-Italic.ttf"), weight: "400", style: "italic", format: "truetype" }),
  ])
    .then(() => document.fonts.ready)
    .then(() => {
      fontsReady = true;
      listeners.forEach((l) => l());
      if (handle !== null) continueRender(handle);
    })
    .catch((err) => {
      // Surface the failure: a missing font must fail the render rather than silently fall back.
      console.error("[fonts] failed to load", err);
      throw err;
    });
}

export const areFontsReady = () => fontsReady;
export const onFontsReady = (cb: () => void) => {
  if (fontsReady) cb();
  else listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Re-renders once fonts are ready. Components that measure text must gate on this. */
export function useFontsReady(): boolean {
  const [ready, setReady] = useState(fontsReady);
  // Hold the frame until the post-font re-render has committed.
  const [handle] = useState(() => (fontsReady ? null : delayRender("Waiting for fonts (component)")));
  useEffect(() => {
    const off = onFontsReady(() => setReady(true));
    return () => {
      off();
    };
  }, []);
  useEffect(() => {
    if (ready && handle !== null) continueRender(handle);
  }, [ready, handle]);
  return ready;
}
