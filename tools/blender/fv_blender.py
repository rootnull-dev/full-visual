"""
Full Visual Studio — headless Blender job runner (Blender 4.2+ / 5.x, tested on 5.3.0 arm64).

    blender -b --factory-startup --python-exit-code 1 -P tools/blender/fv_blender.py -- job.json

A job (written by `fv blender`, see scripts/lib/blender.ts) describes one shot: model, presets, animation windows in
Blender frames (1-based; Remotion scene-local frame f = Blender frame f + 1), output. Everything is deterministic: no
wall clock, seeded randomness, keyframes only. Modes:
  render     frame sequence (####.png) + track.json (per-part screen positions) + scene-info.json [+ scene.blend]
  thumbnail  one square JPEG for the asset library
  inspect    scene-info.json only (parts, materials, dimensions)

Presets (job["presets"]):
  look       realistic | clay | studio-matte
  lighting   studio-rim | product-softbox | dramatic-top
  camera     {move: orbit|dolly-in|crane-up|push-orbit|pull-orbit|static, lens, start_deg, end_deg, elevation_deg,
              dolly (0..1 distance change), dof, fstop, frame_y}
  animation  [{type: reveal|explode|collapse|highlight|turntable|cutaway, start, end, ...}]
  particles  {count, seed, size}
"""
import json
import math
import os
import random
import sys

import bpy
import mathutils
from bpy_extras.object_utils import world_to_camera_view

ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
JOB = json.load(open(ARGS[0]))
P = JOB.get("presets", {})


def log(*a):
    print("[fv-blender]", *a, flush=True)


def setp(obj, name, value):
    """set a property if this Blender version has it (Eevee/Cycles settings move between versions)"""
    try:
        setattr(obj, name, value)
        return True
    except Exception:
        return False


def hex_lin(h, fallback=(1, 1, 1)):
    try:
        h = h.lstrip("#")
        rgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
        return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)
    except Exception:
        return fallback


ACCENT = hex_lin(JOB.get("brand", {}).get("accent", "#C6F432"))
SCENE = None


# ------------------------------------------------------------------ setup


def reset():
    global SCENE
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SCENE = bpy.context.scene
    SCENE.unit_settings.scale_length = 1.0


def setup_render():
    out = JOB["output"]
    r = SCENE.render
    mode = JOB.get("mode", "render")
    engine = JOB.get("engine", "eevee")
    if engine == "cycles":
        r.engine = "CYCLES"
        prefs = bpy.context.preferences.addons["cycles"].preferences
        try:
            prefs.compute_device_type = "METAL"
            prefs.get_devices()
            for d in prefs.devices:
                d.use = d.type == "METAL"
            SCENE.cycles.device = "GPU"
        except Exception as e:  # CPU fallback
            log("Metal unavailable, CPU:", e)
        SCENE.cycles.samples = int(JOB.get("samples", 96))
        setp(SCENE.cycles, "use_denoising", True)
        setp(SCENE.cycles, "denoiser", "OPENIMAGEDENOISE")
        setp(SCENE.cycles, "use_adaptive_sampling", True)
    else:
        eevee_id = next((e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items if "EEVEE" in e.identifier), "BLENDER_EEVEE")
        r.engine = eevee_id
        ee = SCENE.eevee
        setp(ee, "taa_render_samples", int(JOB.get("samples", 32)))
        setp(ee, "use_raytracing", JOB.get("quality") == "final")
        setp(ee, "use_shadows", True)
        setp(ee, "shadow_ray_count", 2)
        setp(ee, "shadow_step_count", 8)
        setp(ee, "use_gtao", True)
        setp(ee, "fast_gi_method", "GLOBAL_ILLUMINATION")
    r.resolution_x = int(out["width"])
    r.resolution_y = int(out["height"])
    r.resolution_percentage = int(out.get("scale", 100))
    r.film_transparent = bool(out.get("transparent", True))
    setp(SCENE.view_settings, "view_transform", "AgX")
    setp(SCENE.view_settings, "look", P.get("grade", "AgX - Medium High Contrast"))
    r.fps = int(JOB.get("fps", 30))
    SCENE.frame_start = 1
    SCENE.frame_end = int(JOB.get("frames", 1))
    SCENE.frame_step = int(out.get("step", 1))
    mb = JOB.get("motion_blur", False)
    setp(r, "use_motion_blur", bool(mb))
    setp(r, "motion_blur_shutter", 0.35)
    if mode == "thumbnail":
        r.image_settings.file_format = "JPEG"
        r.image_settings.quality = 88
        r.film_transparent = False
    elif out.get("format", "PNG") == "JPEG":
        r.image_settings.file_format = "JPEG"
        r.image_settings.quality = 92
        r.film_transparent = False
    else:
        r.image_settings.file_format = "PNG"
        r.image_settings.color_mode = "RGBA" if r.film_transparent else "RGB"
        r.image_settings.compression = 30
    r.use_overwrite = False  # incremental: frames already on disk are skipped
    r.use_placeholder = True
    r.use_file_extension = True


# ------------------------------------------------------------------ model


def import_model():
    m = JOB["model"]
    p = m["path"]
    ext = os.path.splitext(p)[1].lower()
    before = set(bpy.data.objects)
    if ext in (".gltf", ".glb"):
        bpy.ops.import_scene.gltf(filepath=p)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=p)
    elif ext in (".usd", ".usda", ".usdc", ".usdz"):
        bpy.ops.wm.usd_import(filepath=p)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=p)
    elif ext == ".blend":
        with bpy.data.libraries.load(p) as (src, dst):
            dst.objects = src.objects
        for o in dst.objects:
            if o:
                SCENE.collection.objects.link(o)
    else:
        raise SystemExit(f"unsupported model format {ext}")
    objs = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in objs if o.type == "MESH"]
    # flatten hierarchy, bake transforms
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in objs:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    select(meshes)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # normalise: largest dimension = 1 m, centred at the origin
    lo, hi = bounds(meshes)
    size = max(hi - lo)
    s = float(m.get("size", 1.0)) / size if size > 0 else 1.0
    c = (lo + hi) / 2
    for o in meshes:
        for v in o.data.vertices:
            v.co = (v.co - c) * s
        o.data.update()
    return meshes, s


def select(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or (objs[0] if objs else None)


def bounds(objs):
    lo = mathutils.Vector((1e9, 1e9, 1e9))
    hi = mathutils.Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for corner in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(corner)
            lo = mathutils.Vector(map(min, lo, w))
            hi = mathutils.Vector(map(max, hi, w))
    return lo, hi


def dominant_material(o):
    counts = {}
    for p in o.data.polygons:
        counts[p.material_index] = counts.get(p.material_index, 0) + p.area
    if not counts or not o.data.materials:
        return "none"
    idx = max(counts, key=counts.get)
    mat = o.data.materials[idx] if idx < len(o.data.materials) else None
    return mat.name if mat else "none"


def split_parts(meshes):
    """Group the model into readable parts for an exploded view.
    split=objects keeps the file's objects; split=auto/loose separates loose pieces, then clusters them into layers
    along the explode axis (natural breaks) and by dominant material, and joins each cluster into one part."""
    cfg = JOB.get("parts", {})
    mode = cfg.get("split", "auto")
    max_parts = int(cfg.get("max", 8))
    lo, hi = bounds(meshes)
    dims = hi - lo
    axis = cfg.get("axis", "auto")
    ax = {"x": 0, "y": 1, "z": 2}.get(axis, min(range(3), key=lambda i: dims[i]))
    if mode == "objects" and len(meshes) >= 2:
        parts = meshes
    else:
        if mode in ("auto", "loose") and (mode == "loose" or len(meshes) < 3):
            for o in list(meshes):
                select([o])
                bpy.ops.object.mode_set(mode="EDIT")
                bpy.ops.mesh.select_all(action="SELECT")
                bpy.ops.mesh.separate(type="LOOSE")
                bpy.ops.object.mode_set(mode="OBJECT")
        pieces = [o for o in bpy.data.objects if o.type == "MESH"]
        info = []
        for o in pieces:
            a, b = bounds([o])
            info.append((o, ((a + b) / 2)[ax], dominant_material(o), max((b - a).x, 1e-4) * max((b - a).y, 1e-4) * max((b - a).z, 1e-4)))
        layers = int(cfg.get("layers", 4))
        coords = sorted(set(round(i[1], 4) for i in info))
        gaps = sorted(((coords[k + 1] - coords[k], k) for k in range(len(coords) - 1)), reverse=True)[: max(0, layers - 1)]
        cuts = sorted(coords[k] for _, k in gaps)

        def layer_of(v):
            return sum(1 for cpos in cuts if round(v, 4) > cpos)

        groups = {}
        for o, v, mat, vol in info:
            key = (layer_of(v), mat if cfg.get("by_material", True) else "")
            groups.setdefault(key, []).append((o, vol))
        # too many groups → merge the smallest into the neighbour layer with the same material, else nearest layer
        while len(groups) > max_parts:
            small = min(groups, key=lambda k: sum(v for _, v in groups[k]))
            others = [k for k in groups if k != small]
            target = min(others, key=lambda k: (k[1] != small[1], abs(k[0] - small[0])))
            groups[target].extend(groups.pop(small))
        parts = []
        for i, (key, members) in enumerate(sorted(groups.items())):
            objs = [o for o, _ in members]
            select(objs, objs[0])
            if len(objs) > 1:
                bpy.ops.object.join()
            j = bpy.context.view_layer.objects.active
            j.name = f"part_{i:02d}_{key[1] or 'mix'}"
            parts.append(j)
    select(parts)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    for o in parts:
        o["fv_base"] = list(o.location)
    return parts, ax


# ------------------------------------------------------------------ looks, light, world


def apply_look(parts):
    look = P.get("look", "realistic")
    if look in ("clay", "studio-matte"):
        mat = bpy.data.materials.new("fv_clay")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (0.62, 0.62, 0.64, 1) if look == "clay" else (0.08, 0.08, 0.09, 1)
        bsdf.inputs["Roughness"].default_value = 0.55
        for o in parts:
            o.data.materials.clear()
            o.data.materials.append(mat)


def area(name, loc, energy, size, color, target=(0, 0, 0)):
    d = bpy.data.lights.new(name, "AREA")
    d.energy = energy
    d.size = size
    d.shape = "DISK" if "rim" in name else "RECTANGLE"
    if d.shape == "RECTANGLE":
        d.size_y = size * 0.6
    d.color = color
    o = bpy.data.objects.new(name, d)
    SCENE.collection.objects.link(o)
    o.location = loc
    direction = mathutils.Vector(target) - mathutils.Vector(loc)
    o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return o


def setup_lights(radius):
    preset = P.get("lighting", "studio-rim")
    k = max(radius, 0.5) / 0.75  # energies tuned for a ~1 m subject at ~2.5 m
    warm = (1.0, 0.94, 0.86)
    cool = (0.82, 0.9, 1.0)
    lights = []
    if preset == "product-softbox":
        lights += [area("key", (-2.2 * k, -1.6 * k, 1.4 * k), 380 * k * k, 2.2 * k, warm), area("fill", (2.2 * k, -1.4 * k, 0.8 * k), 220 * k * k, 2.2 * k, cool)]
        lights += [area("top", (0, 0, 2.6 * k), 260 * k * k, 2.0 * k, (1, 1, 1)), area("rim_accent", (0.6 * k, 2.4 * k, 1.0 * k), 300 * k * k, 0.8 * k, ACCENT)]
    elif preset == "dramatic-top":
        lights += [area("key_top", (0.3 * k, -0.6 * k, 2.6 * k), 520 * k * k, 1.0 * k, warm)]
        lights += [area("rim_accent", (1.8 * k, 2.0 * k, 0.8 * k), 520 * k * k, 0.6 * k, ACCENT), area("rim_white", (-1.8 * k, 1.8 * k, 1.2 * k), 260 * k * k, 0.6 * k, cool)]
    else:  # studio-rim
        lights += [area("key", (-1.8 * k, -2.0 * k, 1.7 * k), 420 * k * k, 1.6 * k, warm), area("fill", (2.2 * k, -1.4 * k, 0.2 * k), 70 * k * k, 2.0 * k, cool)]
        lights += [area("rim_accent", (1.6 * k, 2.1 * k, 1.1 * k), 460 * k * k, 0.7 * k, ACCENT), area("rim_white", (-1.7 * k, 1.9 * k, 0.6 * k), 300 * k * k, 0.7 * k, cool)]
    return lights


def setup_world():
    w = bpy.data.worlds.new("fv_world")
    SCENE.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    h = JOB.get("hdri")
    if h and os.path.exists(h["path"]):
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(h["path"])
        mapping = nt.nodes.new("ShaderNodeMapping")
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
        mapping.inputs["Rotation"].default_value[2] = math.radians(float(h.get("rotation", 0)))
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = float(h.get("strength", 0.5))
    else:
        bg.inputs["Color"].default_value = (0.012, 0.012, 0.014, 1)
        bg.inputs["Strength"].default_value = 1.0


# ------------------------------------------------------------------ animation helpers


def key_interp(obj_or_data, kind="BEZIER", easing="AUTO"):
    ad = obj_or_data.animation_data
    if not ad or not ad.action:
        return
    for fc in fcurves_of(ad.action):
        for kp in fc.keyframe_points:
            kp.interpolation = kind
            kp.easing = easing
            if kind == "BEZIER":
                kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"


def fcurves_of(action):
    """Blender 4.4+ layered actions keep fcurves in channelbags; older actions expose .fcurves"""
    if hasattr(action, "fcurves") and len(getattr(action, "fcurves", [])):
        return list(action.fcurves)
    out = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in getattr(strip, "channelbags", []):
                out.extend(bag.fcurves)
    return out


def explode_offsets(parts, ax, cfg, center):
    """Offset per part: layered along the explode axis (pivot = largest part stays), plus a radial nudge."""
    spread = float(cfg.get("spread", 1.0))
    radial = float(cfg.get("radial", 0.15))
    mode = cfg.get("mode", "axis")
    lo, hi = bounds(parts)
    depth = max((hi - lo)[ax], 0.18 * max(hi - lo))
    vol = lambda o: max(o.dimensions.x, 1e-3) * max(o.dimensions.y, 1e-3) * max(o.dimensions.z, 1e-3)
    order = sorted(parts, key=lambda o: o["fv_base"][ax])
    pivot = order.index(max(parts, key=vol)) if cfg.get("pivot", "largest") == "largest" else (len(order) - 1) / 2
    out = {}
    for rank, o in enumerate(order):
        base = mathutils.Vector(o["fv_base"])
        off = mathutils.Vector((0, 0, 0))
        if mode == "radial":
            d = base - center
            off = (d.normalized() if d.length > 1e-6 else mathutils.Vector((0, 0, 1))) * spread * 0.5
        else:
            off[ax] = (rank - pivot) * depth * spread
            sideways = base - center
            sideways[ax] = 0
            off += sideways * radial
        if cfg.get("flip"):
            off[ax] = -off[ax]
        out[o.name] = off
    return out


def animate(parts, ax, lights, model_root):
    center = mathutils.Vector((0, 0, 0))
    offsets = {}
    for a in P.get("animation", []):
        t = a["type"]
        s, e = int(a["start"]), int(a["end"])
        if t in ("explode", "collapse"):
            offsets = explode_offsets(parts, ax, a, center)
            stagger = float(a.get("stagger", 0.3))
            n = max(1, len(parts) - 1)
            order = sorted(parts, key=lambda o: -offsets[o.name].length)  # farthest travellers leave first
            for i, o in enumerate(order):
                base = mathutils.Vector(o["fv_base"])
                span = (e - s) * (1 - stagger)
                ps = s + (e - s) * stagger * i / n
                a_pos, b_pos = (base, base + offsets[o.name]) if t == "explode" else (base + offsets[o.name], base)
                o.location = a_pos
                o.keyframe_insert("location", frame=int(round(ps)))
                o.location = b_pos
                o.keyframe_insert("location", frame=int(round(ps + span)))
        elif t == "turntable":
            model_root.rotation_euler[2] = math.radians(float(a.get("from_deg", -20)))
            model_root.keyframe_insert("rotation_euler", frame=s)
            model_root.rotation_euler[2] = math.radians(float(a.get("to_deg", 20)))
            model_root.keyframe_insert("rotation_euler", frame=e)
        elif t == "reveal":
            for L in lights:
                full = L.data.energy
                L.data.energy = full * float(a.get("from", 0.0))
                L.data.keyframe_insert("energy", frame=s)
                L.data.energy = full
                L.data.keyframe_insert("energy", frame=e)
                key_interp(L.data)
            model_root.rotation_euler[2] = math.radians(float(a.get("turn_deg", -25)))
            model_root.keyframe_insert("rotation_euler", frame=s)
            model_root.rotation_euler[2] = 0
            model_root.keyframe_insert("rotation_euler", frame=e)
        elif t == "highlight":
            target = pick_part(parts, a.get("part"))
            if not target:
                continue
            col = hex_lin(a["color"]) if a.get("color") else ACCENT
            for slot in target.material_slots:
                if not slot.material:
                    continue
                m = slot.material.copy()
                slot.material = m
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.use_nodes else None
                if not bsdf:
                    continue
                sock = bsdf.inputs.get("Emission Color") or bsdf.inputs.get("Emission")
                strength = bsdf.inputs.get("Emission Strength")
                if sock is None or strength is None:
                    continue
                sock.default_value = (*col, 1)
                for f, v in ((s, 0.0), (s + max(1, (e - s) // 3), float(a.get("strength", 1.2))), (e, float(a.get("hold", 0.35)))):
                    strength.default_value = v
                    strength.keyframe_insert("default_value", frame=f)
        elif t == "cutaway":
            cut_parts = [pick_part(parts, n) for n in a.get("parts", [])] or [max(parts, key=lambda o: o.dimensions.length)]
            lo, hi = bounds(parts)
            size = (hi - lo).length
            bpy.ops.mesh.primitive_cube_add(size=1)
            cutter = bpy.context.active_object
            cutter.name = "fv_cutter"
            cutter.scale = (size, size, size)
            cutter.display_type = "WIRE"
            cutter.hide_render = True
            axis_i = {"x": 0, "y": 1, "z": 2}[a.get("axis", "x")]
            start_loc = mathutils.Vector((0, 0, 0))
            start_loc[axis_i] = size * 1.2
            end_loc = mathutils.Vector((0, 0, 0))
            end_loc[axis_i] = size * 0.5 + (hi - lo)[axis_i] * float(a.get("depth", 0.0))
            cutter.location = start_loc
            cutter.keyframe_insert("location", frame=s)
            cutter.location = end_loc
            cutter.keyframe_insert("location", frame=e)
            for o in filter(None, cut_parts):
                mod = o.modifiers.new("fv_cut", "BOOLEAN")
                mod.operation = "DIFFERENCE"
                mod.object = cutter
                setp(mod, "solver", a.get("solver", "FAST"))
    for o in parts:
        key_interp(o)
    key_interp(model_root)
    return offsets


def pick_part(parts, ref):
    if ref is None:
        return None
    if isinstance(ref, int):
        return parts[ref] if 0 <= ref < len(parts) else None
    return next((o for o in parts if o.name == ref or o.name.startswith(str(ref))), None)


# ------------------------------------------------------------------ camera


def setup_camera(radius):
    c = P.get("camera", {})
    lens = float(c.get("lens", 70))
    target = bpy.data.objects.new("fv_target", None)
    SCENE.collection.objects.link(target)
    rig = bpy.data.objects.new("fv_rig", None)
    SCENE.collection.objects.link(rig)
    cam_data = bpy.data.cameras.new("fv_cam")
    cam_data.lens = lens
    cam_data.sensor_fit = "AUTO"
    cam = bpy.data.objects.new("fv_cam", cam_data)
    SCENE.collection.objects.link(cam)
    cam.parent = rig
    SCENE.camera = cam
    w, h = JOB["output"]["width"], JOB["output"]["height"]
    aspect = min(w, h) / max(w, h)
    half_short = math.atan(18.0 / lens * aspect)
    dist = radius / math.sin(half_short) * float(c.get("fit", 1.08))
    elev = math.radians(float(c.get("elevation_deg", 14)))
    frame_y = float(c.get("frame_y", 0.5))  # subject centre, fraction of frame height from the top
    cam_data.shift_y = -(0.5 - frame_y) if h >= w else 0
    cam_data.shift_y *= 1.0
    con = cam.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    if c.get("dof", True):
        cam_data.dof.use_dof = True
        cam_data.dof.focus_object = target
        cam_data.dof.aperture_fstop = float(c.get("fstop", 4.0))
    move = c.get("move", "orbit")
    F = SCENE.frame_end
    a0, a1 = math.radians(float(c.get("start_deg", -30))), math.radians(float(c.get("end_deg", 15)))
    dolly = float(c.get("dolly", 0.12))

    def place(frame, ang, d, el):
        rig.rotation_euler = (0, 0, ang)
        rig.keyframe_insert("rotation_euler", frame=frame)
        cam.location = (0, -d * math.cos(el), d * math.sin(el))
        cam.keyframe_insert("location", frame=frame)

    if move == "static":
        place(1, a0, dist, elev)
    elif move == "dolly-in":
        place(1, a0, dist * (1 + dolly), elev)
        place(F, a0, dist, elev)
    elif move == "crane-up":
        place(1, a0, dist, elev - math.radians(12))
        place(F, a1, dist, elev + math.radians(10))
    elif move == "pull-orbit":  # start close on the assembled object, pull back as it opens up
        place(1, a0, dist * (1 - dolly), elev)
        place(F, a1, dist, elev)
    elif move == "push-orbit":
        place(1, a0, dist * (1 + dolly), elev)
        place(F, a1, dist * (1 - dolly * 0.5), elev)
    else:  # orbit
        place(1, a0, dist, elev)
        place(F, a1, dist, elev)
    key_interp(rig)
    key_interp(cam)
    return cam, target


def autofit(cam, parts):
    """Scale the camera distance so the subject (all frames, exploded included) fills `fill_w` of the frame width and
    at most `fill_h` of its height. Two passes of projected bounding boxes; perspective makes one pass approximate."""
    c = P.get("camera", {})
    fill_w, fill_h = float(c.get("fill_w", 0.78)), float(c.get("fill_h", 0.5))
    F = SCENE.frame_end
    samples = sorted(set([1, F] + list(range(1, F + 1, max(1, F // 32)))))
    for _ in range(3):
        xs, ys = [], []
        for f in samples:
            SCENE.frame_set(f)
            dg = bpy.context.evaluated_depsgraph_get()
            for o in parts:
                ev = o.evaluated_get(dg)
                for cn in ev.bound_box:
                    v = world_to_camera_view(SCENE, cam, ev.matrix_world @ mathutils.Vector(cn))
                    xs.append(v.x)
                    ys.append(v.y)
        # half-extents around the framing point (x centre, y = frame_y), so an off-centre part cannot leave the frame
        cy = 1 - float(c.get("frame_y", 0.5))
        half_w = max(max(xs) - 0.5, 0.5 - min(xs))
        half_h = max(max(ys) - cy, cy - min(ys))
        ratio = max(2 * half_w / fill_w, 2 * half_h / fill_h)
        if abs(ratio - 1) < 0.03:
            break
        for fc in fcurves_of(cam.animation_data.action):
            if fc.data_path == "location":
                for kp in fc.keyframe_points:
                    kp.co[1] *= ratio
                    kp.handle_left[1] *= ratio
                    kp.handle_right[1] *= ratio
                fc.update()
    SCENE.frame_set(1)


# ------------------------------------------------------------------ particles


def dust(radius):
    cfg = P.get("particles")
    if not cfg:
        return
    rng = random.Random(int(cfg.get("seed", 7)))
    mat = bpy.data.materials.new("fv_dust")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*ACCENT, 1) if cfg.get("accent") else (1, 0.97, 0.9, 1)
    em.inputs["Strength"].default_value = float(cfg.get("glow", 2.0))
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=float(cfg.get("size", 0.004)) * radius / 0.5)
    proto = bpy.context.active_object
    proto.data.materials.append(mat)
    proto.hide_render = True
    proto.hide_viewport = True
    F = SCENE.frame_end
    for i in range(int(cfg.get("count", 60))):
        o = bpy.data.objects.new(f"dust_{i}", proto.data)
        SCENE.collection.objects.link(o)
        p0 = mathutils.Vector((rng.uniform(-1.6, 1.6), rng.uniform(-1.2, 1.6), rng.uniform(-1.8, 1.8))) * radius
        drift = mathutils.Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.05, 0.05), rng.uniform(0.04, 0.22))) * radius
        o.location = p0
        o.keyframe_insert("location", frame=1)
        o.location = p0 + drift
        o.keyframe_insert("location", frame=F)
        key_interp(o, "LINEAR")


# ------------------------------------------------------------------ outputs


def scene_info(parts, scale, ax, offsets):
    lo, hi = bounds(parts)
    return {
        "blender": bpy.app.version_string,
        "engine": SCENE.render.engine,
        "scale": scale,
        "explode_axis": "xyz"[ax],
        "dimensions_normalised": list(hi - lo),
        "dimensions_original_m": [d / scale for d in (hi - lo)],
        "parts": [
            {
                "name": o.name,
                "vertices": len(o.data.vertices),
                "materials": [s.material.name for s in o.material_slots if s.material],
                "offset": list(offsets.get(o.name, (0, 0, 0))),
            }
            for o in parts
        ],
        "materials": sorted({s.material.name for o in parts for s in o.material_slots if s.material}),
    }


def export_tracks(parts, cam, target):
    """Per-part screen position (design px) for every frame, so Remotion callouts can follow parts."""
    dw, dh = JOB.get("design", [1080, 1920])
    tracks = {o.name: [] for o in parts}
    tracks["_target"] = []
    for f in range(1, SCENE.frame_end + 1):
        SCENE.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for o in parts:
            ev = o.evaluated_get(dg)
            pts = [ev.matrix_world @ mathutils.Vector(cn) for cn in ev.bound_box]
            ctr = sum(pts, mathutils.Vector((0, 0, 0))) / 8
            v = world_to_camera_view(SCENE, cam, ctr)
            tracks[o.name].append([round(v.x * dw, 1), round((1 - v.y) * dh, 1)])
        v = world_to_camera_view(SCENE, cam, target.matrix_world.translation)
        tracks["_target"].append([round(v.x * dw, 1), round((1 - v.y) * dh, 1)])
    SCENE.frame_set(1)
    return {"design": [dw, dh], "frames": SCENE.frame_end, "parts": tracks}


def main():
    reset()
    setup_render()
    meshes, scale = import_model()
    parts, ax = split_parts(meshes)
    root = bpy.data.objects.new("fv_model", None)
    SCENE.collection.objects.link(root)
    for o in parts:
        o.parent = root
    apply_look(parts)
    setup_world()
    lo, hi = bounds(parts)
    radius0 = (hi - lo).length / 2
    lights = setup_lights(radius0)
    offsets = animate(parts, ax, lights, root)
    # frame the exploded state: radius of the bounding box including offsets
    ex_lo, ex_hi = lo.copy(), hi.copy()
    for o in parts:
        a, b = bounds([o])
        off = offsets.get(o.name, mathutils.Vector((0, 0, 0)))
        ex_lo = mathutils.Vector(map(min, ex_lo, a + off))
        ex_hi = mathutils.Vector(map(max, ex_hi, b + off))
    radius = max(radius0, (ex_hi - ex_lo).length / 2)
    cam, target = setup_camera(radius)
    if P.get("camera", {}).get("autofit", True):
        autofit(cam, parts)
    dust(radius)
    mode = JOB.get("mode", "render")
    out_dir = JOB["output"]["dir"]
    os.makedirs(out_dir, exist_ok=True)
    info = scene_info(parts, scale, ax, offsets)
    json.dump(info, open(os.path.join(out_dir, "scene-info.json"), "w"), indent=1)
    if mode == "inspect":
        log("inspect done:", len(parts), "parts")
        return
    if mode == "thumbnail":
        SCENE.frame_set(int(JOB.get("thumb_frame", SCENE.frame_end)))
        SCENE.render.filepath = os.path.join(out_dir, JOB["output"].get("name", "thumb.jpg"))
        bpy.ops.render.render(write_still=True)
        log("thumbnail written")
        return
    if JOB.get("track", True):
        json.dump(export_tracks(parts, cam, target), open(os.path.join(out_dir, "track.json"), "w"))
    if JOB.get("save_blend", True):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "scene.blend"), compress=True)
    SCENE.render.filepath = os.path.join(out_dir, "####")
    bpy.ops.render.render(animation=True)
    log("render done:", SCENE.frame_end, "frames step", SCENE.frame_step)


main()
