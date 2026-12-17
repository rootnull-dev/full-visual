"""Original, generic in-ear wireless earbud, built procedurally for exploded views (no download, no AI generation).

Usage:
  blender -b --factory-startup --python-exit-code 1 -P tools/blender/procedural/earbud.py -- out.blend

Parts are separate objects stacked along +Z (top = outside, away from the ear; bottom = into the ear), so a
BlenderShot with `parts: { split: "objects", axis: "z" }` explodes them into a vertical column:
  outer_mic · shell_back · battery · chip · driver · shell_front · inner_mic · tip
Not modelled on any specific product. Units are millimetres x 0.001 (fv_blender normalises the size anyway).
"""
import math
import sys

import bmesh
import bpy
import mathutils

MM = 0.001


def material(name, color, rough=0.4, metal=0.0, coat=0.0, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for key in ("Coat Weight", "Clearcoat"):
        if key in b.inputs:
            b.inputs[key].default_value = coat
            break
    if sss and "Subsurface Weight" in b.inputs:
        b.inputs["Subsurface Weight"].default_value = sss
    return m


def obj_from(bm, name, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def apply_mods(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def cyl(r, h, z, segs=64, r2=None, caps=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r * MM, radius2=(r2 if r2 is not None else r) * MM, depth=h * MM)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, z * MM))
    return bm


def half_shell(sx, sy, sz, keep_top, thick, name, mat):
    bm = bmesh.new()
    # odd ring count: no vertex ring sits exactly on the cut plane (an on-plane ring left a striped seam)
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=33, radius=1.0)
    bmesh.ops.scale(bm, vec=(sx * MM, sy * MM, sz * MM), verts=bm.verts)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=keep_top, clear_outer=not keep_top)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from(bm, name, mat, smooth=True)
    s = o.modifiers.new("solid", "SOLIDIFY")
    s.thickness = thick * MM
    s.offset = -1
    return o


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    j.name = name
    j.data.name = name
    return j


def main(out):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    shell_m = material("shell_pearl", (0.86, 0.86, 0.84), rough=0.22, coat=0.6)
    tip_m = material("tip_silicone", (0.55, 0.57, 0.6), rough=0.62, sss=0.15)
    mesh_m = material("mic_mesh", (0.05, 0.05, 0.055), rough=0.35, metal=0.9)
    gold_m = material("mic_gold", (0.83, 0.62, 0.28), rough=0.3, metal=1.0)
    pcb_m = material("pcb", (0.04, 0.18, 0.14), rough=0.45)
    ic_m = material("ic_black", (0.02, 0.02, 0.022), rough=0.3)
    cell_m = material("battery_steel", (0.72, 0.73, 0.75), rough=0.25, metal=1.0)
    drv_m = material("driver_metal", (0.12, 0.12, 0.13), rough=0.3, metal=0.8)
    cone_m = material("driver_cone", (0.75, 0.76, 0.78), rough=0.5)

    # outside: back cover with a mic grille on top
    back = half_shell(10.0, 8.6, 6.4, True, 0.8, "shell_back", shell_m)
    apply_mods(back)
    back.location.z = 0.3 * MM  # small seam gap so the two shell rims never z-fight
    grille = obj_from(cyl(2.4, 0.7, 6.75), "outer_mic", mesh_m)
    ring = obj_from(cyl(2.9, 0.4, 6.55, r2=2.9), "outer_ring", gold_m)
    outer_mic = join([grille, ring], "outer_mic")

    # battery (coin cell) with a darker band
    cell = obj_from(cyl(4.8, 2.4, 3.0), "battery", cell_m)
    band = obj_from(cyl(4.85, 0.6, 3.0), "battery_band", ic_m)
    battery = join([cell, band], "battery")

    # logic board: PCB disc + main chip + a few small parts
    pcb = obj_from(cyl(6.6, 0.8, 0.9), "chip", pcb_m)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(3.4 * MM, 3.4 * MM, 0.7 * MM), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 1.65 * MM))
    ic = obj_from(bm, "ic", ic_m)
    smalls = []
    for i, (x, y) in enumerate(((3.6, 1.2), (-3.4, 2.0), (0.6, -3.9), (-2.4, -3.0), (3.0, -2.4))):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(1.1 * MM, 0.7 * MM, 0.5 * MM), verts=bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(x * MM, y * MM, 1.55 * MM))
        smalls.append(obj_from(bm, f"smd{i}", gold_m if i % 2 else ic_m))
    chip = join([pcb, ic, *smalls], "chip")

    # speaker driver: frame ring, magnet, cone
    frame = obj_from(cyl(5.8, 1.4, -1.6), "driver", drv_m)
    cone = obj_from(cyl(5.2, 1.0, -2.6, r2=1.6), "driver_cone", cone_m)
    dome = obj_from(cyl(1.6, 0.4, -3.2), "driver_dome", cone_m)
    driver = join([frame, cone, dome], "driver")

    # inside: front shell + nozzle that points into the ear
    front = half_shell(10.0, 8.6, 5.4, False, 0.8, "shell_front", shell_m)
    nozzle = obj_from(cyl(3.2, 4.2, -6.8, segs=64, caps=False), "nozzle", shell_m)
    sn = nozzle.modifiers.new("solid", "SOLIDIFY")
    sn.thickness = 0.6 * MM
    for p in nozzle.data.polygons:
        p.use_smooth = True
    apply_mods(front)
    apply_mods(nozzle)
    # dark gasket ring along the seam between the two shell halves
    gasket = obj_from(cyl(10.18, 0.55, 0.15), "gasket", drv_m)
    gasket.scale = (1.0, 8.6 / 10.0, 1.0)
    shell_front = join([front, nozzle, gasket], "shell_front")

    # inner (feedback) mic sits inside the nozzle, facing the ear
    inner_mic = obj_from(cyl(1.3, 0.8, -7.6), "inner_mic", gold_m)

    # silicone ear tip: a soft dome (open at the pole for the sound) hugging the nozzle end
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=1.0)
    bmesh.ops.scale(bm, vec=(6.4 * MM, 6.4 * MM, 4.4 * MM), verts=bm.verts)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_outer=True)
    hole = [f for f in bm.faces if f.calc_center_median().z < -3.9 * MM]
    bmesh.ops.delete(bm, geom=hole, context="FACES")
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -8.4 * MM))
    tip = obj_from(bm, "tip", tip_m, smooth=True)
    st = tip.modifiers.new("solid", "SOLIDIFY")
    st.thickness = 0.7 * MM
    st.offset = 1
    apply_mods(tip)

    for o in (back, outer_mic, battery, chip, driver, shell_front, inner_mic, tip):
        o.data.name = o.name
    bpy.ops.wm.save_as_mainfile(filepath=out)
    print("earbud saved", out, [o.name for o in bpy.data.objects])


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv:
        raise SystemExit("usage: blender -b -P earbud.py -- out.blend")
    main(argv[0])
