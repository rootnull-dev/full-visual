# MCP for Blender — optional interactive control (INSTALLED 2026-12-11, user approved)

Status: **installed on this Mac** after the user's explicit OK. The headless pipeline (`fv blender`,
`tools/blender/fv_blender.py`) does not need it and runs Blender with `--factory-startup`, so the add-on never loads there.

What was done (2026-12-11):
- `DISABLE_TELEMETRY=true uvx mcp-for-blender@2.5.2 install-addon` → `~/Library/Application Support/Blender/5.3/scripts/addons/blender_mcp.py`
  (SHA-256 identical to the reviewed `src/blender_mcp/bundled/addon.py`; PyPI wheel 2.5.2).
- Enabled persistently via headless Blender (`addon_utils.enable(..., persistent=True)` + save prefs); the previous prefs
  are backed up at `…/Blender/5.3/config/userpref.blend.before-mcp.bak`.
- Add-on defaults checked: telemetry consent off, remote connections off (localhost only), every asset/generator
  integration off (Poly Haven, Sketchfab, Hyper3D, Hunyuan, Tripo, Meshy, World Labs, image/video generation). Auto-start on.
- Claude Code: `.mcp.json` (project scope) runs `uvx mcp-for-blender@2.5.2` with `DISABLE_TELEMETRY=true`.
  `.claude/settings.json` denies the paid tools (`generate_3d`, `generate_gaussian_world`, `generate_image`, `generate_video`).
  Claude Code asks once to approve the project server (the user approves it; agents must not).
- Verified: Blender GUI opened → add-on listening on 127.0.0.1:9876 after 3 s → raw `get_scene_info` success; MCP stdio
  handshake → server "MCP for Blender" 1.30.0, 12 tools; `tools/call get_scene_info` returned the live scene.
- Codex is not installed on this Mac; when it is: `codex mcp add blender --env DISABLE_TELEMETRY=true -- uvx mcp-for-blender@2.5.2`.

Use: open Blender (the server auto-starts; N-panel → "MCP for Blender" shows it), then ask Claude to inspect/modify the
scene. Do not enable the generator integrations in the add-on preferences without the user's approval (paid).
Uninstall: `claude mcp remove blender -s project`, delete `blender_mcp.py` from the add-ons folder (or disable it in
Preferences), restore the prefs backup if wanted.

Review (read-only, 2026-12-11, github.com/ahujasid/mcp-for-blender, `pyproject.toml` version 2.5.2):
- Licence: GPL-3.0-or-later from 2.4.0 (MIT up to 2.3.4). We only run it as a separate tool; nothing is vendored here.
- Architecture: the Blender add-on (`addon.py`) opens a socket server inside the running Blender GUI on
  `localhost:9876`; the MCP server (`uvx mcp-for-blender`) talks to it. Tools include scene inspection, object
  create/modify, and **arbitrary Python execution in Blender** — treat it like a shell.
- Telemetry: an anonymous usage record (install id, tool name, success, timing, versions, OS) is sent by default;
  prompts/code/screenshots only with opt-in. Disable everything with `DISABLE_TELEMETRY=true`.
- Built-in integrations with Poly Haven (free) and paid generators (Hyper3D/Rodin, Meshy, Tripo, World Labs, …): leave the
  paid ones off — the project rule is no paid calls without approval.
- Their one-line installer (`curl … | sh`) is NOT used; pin a version instead.

Original setup commands (as run; uv at ~/.local/bin/uv):
```bash
uvx mcp-for-blender@2.5.2 install-addon
claude mcp add blender --scope project -e DISABLE_TELEMETRY=true -- uvx mcp-for-blender@2.5.2
codex mcp add blender --env DISABLE_TELEMETRY=true -- uvx mcp-for-blender@2.5.2
```
Then open Blender, N-panel → "MCP for Blender" → Start MCP Server. A render folder's `scene.blend`
(`projects/<id>/assets/renders/<scene>/<dir>/scene.blend`) is a good starting scene to inspect or tweak.
Changes made interactively are not reproducible until they are moved into the job presets / `fv_blender.py`.
