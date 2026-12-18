// Remotion CLI configuration. See https://www.remotion.dev/docs/config
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
Config.setConcurrency(6);
// GPU-backed ANGLE on macOS/Windows; software GL on Linux so headless servers and CI render Three.js scenes too.
// Override with FV_GL=angle|angle-egl|swangle|egl|vulkan (e.g. FV_GL=angle-egl on a Linux box with a GPU).
type Gl = "angle" | "angle-egl" | "swangle" | "egl" | "vulkan" | "swiftshader";
Config.setChromiumOpenGlRenderer((process.env.FV_GL as Gl | undefined) ?? (process.platform === "linux" ? "swangle" : "angle"));
