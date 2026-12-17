import React from "react";
import { AbsoluteFill } from "remotion";
import { Stage } from "../components/backgrounds/Stage";
import "../themes/fonts";

/** Visual QA gallery for library components (extended as components are added). */
export const ComponentGallery: React.FC = () => (
  <AbsoluteFill>
    <Stage tint="indigo" grid />
  </AbsoluteFill>
);
