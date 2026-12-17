# Visual benchmark library

Six short (6 s), silent, reusable reference scenes that set the quality bar for the Three.js-first engine before any
new full video is made (user request, 2026-12-11: "Do not create another full video until these visual benchmarks are
working and I approve their quality").

1. `explode` — realistic 3D hardware exploded view
2. `micro` — microscopic technical mechanism (transistor cutaway)
3. `reveal` — cinematic product reveal
4. `network` — animated network and data flow
5. `particles` — particle scientific visualisation (wave interference)
6. `combo` — 3D object + synced animated infographic (battery cell + charging chart)

Every scene declares its renderer (`render` in storyboard.json); `fv keyframes`/the workspace records what actually
rendered in `review/renderers.json`. All geometry is procedural and original; no downloaded assets.
