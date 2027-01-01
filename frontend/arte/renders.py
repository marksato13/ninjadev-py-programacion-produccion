"""Imágenes de la web y de la mascota, hechas con Blender 5. Todos los modelos son propios.

blender -b --factory-startup -P arte/renders.py -- <carpeta de caras> <salida> [nombre ...]

Sin nombres hace todos los productos. «via-noche» y «via-faros» son la portada; «mascota» escribe además mascota.glb.
Las caras salen de `caras.mjs`. Después se pasan a WebP con `webp.py`.
"""

import math
import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :]
FACES, OUT = Path(ARGS[0]), Path(ARGS[1])
OUT.mkdir(parents=True, exist_ok=True)

BLUE, AMBER, RED, INK, WHITE = "#0b53a6", "#ffb300", "#c1121f", "#14181d", "#f4f5f2"
STEEL, ORANGE, CONCRETE = "#aab2ba", "#f4601a", "#b9bab6"


def rgb(code):
    values = [int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values], 1)


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    bpy.ops.preferences.addon_enable(module="cycles")
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = int(os.environ.get("MUESTRAS", 72))
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.view_settings.view_transform = "Khronos PBR Neutral"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.resolution_percentage = int(os.environ.get("ESCALA", 100))
    return s


def mat(name, color, rough=0.45, metal=0.0, emit=0.0, noise=0.0, coat=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = rgb(color)
        b.inputs["Emission Strength"].default_value = emit
    if noise:
        grain = nodes.new("ShaderNodeTexNoise")
        grain.inputs["Scale"].default_value = 90
        grain.inputs["Detail"].default_value = 8
        coord = nodes.new("ShaderNodeTexCoord")
        links.new(coord.outputs["Object"], grain.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = noise
        bump.inputs["Distance"].default_value = 0.02
        links.new(grain.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], b.inputs["Normal"])
        ramp = nodes.new("ShaderNodeMixRGB")
        ramp.inputs["Color1"].default_value = tuple(c * 0.72 for c in rgb(color)[:3]) + (1,)
        ramp.inputs["Color2"].default_value = tuple(min(1, c * 1.25) for c in rgb(color)[:3]) + (1,)
        links.new(grain.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return m


def steel():
    return mat("acero", STEEL, 0.32, 0.9)


def dark():
    return mat("oscuro", "#22282e", 0.5)


def asphalt():
    return mat("asfalto", "#34383c", 0.9, noise=0.9)


def concrete():
    return mat("concreto", CONCRETE, 0.85, noise=0.35)


def face_mat(name, emit=0.0, over=None, rough=0.38):
    """Cara impresa. `over` es el material que se ve donde la imagen es transparente (pintura sobre asfalto)."""
    m = bpy.data.materials.new(f"cara-{name}")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = 0.25
    b.inputs["Coat Roughness"].default_value = 0.15
    image = nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(FACES / f"{name}.png"))
    image.extension = "EXTEND"
    links.new(image.outputs["Color"], b.inputs["Base Color"])
    if emit:
        links.new(image.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit
    if over:
        under = nodes.new("ShaderNodeBsdfPrincipled")
        under.inputs["Roughness"].default_value = 0.92
        grain = nodes.new("ShaderNodeTexNoise")
        grain.inputs["Scale"].default_value = 130
        grain.inputs["Detail"].default_value = 8
        coord = nodes.new("ShaderNodeTexCoord")
        links.new(coord.outputs["Object"], grain.inputs["Vector"])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.35, 0.7
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = rgb("#24282b"), rgb("#575c60")
        links.new(grain.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], under.inputs["Base Color"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.7
        bump.inputs["Distance"].default_value = 0.01
        links.new(grain.outputs["Fac"], bump.inputs["Height"])
        for shader in (under, b):
            links.new(bump.outputs["Normal"], shader.inputs["Normal"])
        mix = nodes.new("ShaderNodeMixShader")
        links.new(image.outputs["Alpha"], mix.inputs["Fac"])
        links.new(under.outputs["BSDF"], mix.inputs[1])
        links.new(b.outputs["BSDF"], mix.inputs[2])
        links.new(mix.outputs["Shader"], nodes["Material Output"].inputs["Surface"])
    return m


def finish(obj, material, bevel=0.0, smooth=False, segments=3):
    if material:
        obj.data.materials.append(material)
    if bevel:
        mod = obj.modifiers.new("canto", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, segments, "ANGLE"
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def mesh(name, verts, faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def box(size, at, material, bevel=0.01, rot=(0, 0, 0), segments=3):
    x, y, z = (v / 2 for v in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    obj = finish(mesh("caja", v, f), material, bevel, segments=segments)
    obj.location, obj.rotation_euler = at, rot
    return obj


def cyl(r, h, at, material, r2=None, rot=(0, 0, 0), sides=64, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r, radius2=r if r2 is None else r2, depth=h, location=at, rotation=rot)
    obj = bpy.context.object
    bpy.ops.object.shade_smooth_by_angle(angle=0.6)
    return finish(obj, material, bevel)


def ball(r, at, material, scale=(1, 1, 1), seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=at, segments=seg, ring_count=seg // 2)
    obj = bpy.context.object
    obj.scale = scale
    return finish(obj, material, smooth=True)


def prism(points, depth, at, material, rot=(0, 0, 0), bevel=0.006, face=None, emit=0.0, over=None):
    """Silueta en el plano XZ con grosor hacia +Y. La cara de delante (-Y) puede llevar una imagen."""
    n = len(points)
    v = [(x, 0, z) for x, z in points] + [(x, depth, z) for x, z in points]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    obj = mesh("placa", v, f)
    obj.data.materials.append(material)
    if face:
        obj.data.materials.append(face_mat(face, emit, over))
        obj.data.polygons[0].material_index = 1
        xs, zs = [p[0] for p in points], [p[1] for p in points]
        uv = obj.data.uv_layers.new()
        for poly in obj.data.polygons:
            for loop in poly.loop_indices:
                x, _, z = v[obj.data.loops[loop].vertex_index]
                uv.data[loop].uv = ((x - min(xs)) / (max(xs) - min(xs)), (z - min(zs)) / (max(zs) - min(zs)))
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    if bevel:
        mod = obj.modifiers.new("canto", "BEVEL")
        mod.width, mod.segments, mod.limit_method = bevel, 2, "ANGLE"
    obj.location, obj.rotation_euler = at, rot
    return obj


def rounded(w, h, r, steps=10):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * i / steps)), cz + r * math.sin(math.radians(a0 + 90 * i / steps))) for i in range(steps + 1)]
    return pts


def ngon(n, r, turn=0.0):
    return [(r * math.cos(turn + 2 * math.pi * i / n), r * math.sin(turn + 2 * math.pi * i / n)) for i in range(n)]


def soft(points, r, steps=8):
    """Redondea las esquinas de un polígono."""
    out = []
    for i, p in enumerate(points):
        a, b, c = Vector(points[i - 1]), Vector(p), Vector(points[(i + 1) % len(points)])
        p1, p2 = b + (a - b).normalized() * r, b + (c - b).normalized() * r
        for k in range(steps + 1):
            t = k / steps
            q = p1 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p2 * t**2
            out.append((q.x, q.y))
    return out


OCT = [(x * 1.0824, z * 1.0824) for x, z in ngon(8, 0.5, math.pi / 8)]


def sheet(face, w, h, at, r=0.05, rot=(0, 0, 0), depth=0.02, emit=0.0, shape=None, back=None):
    return prism(shape or rounded(w, h, r), depth, at, back or steel(), rot, 0.004, face, emit)


def rhomb(face, size, at, rot=(0, 0, 0), emit=0.0):
    d = size / 2
    return prism(soft([(0, d), (-d, 0), (0, -d), (d, 0)], size * 0.07), 0.02, at, steel(), rot, 0.004, face, emit)


def post(x, h, y=0.05, r=0.035, z=0.0):
    cyl(r, h, (x, y, z + h / 2), steel())
    cyl(r * 1.15, 0.015, (x, y, z + h + 0.007), dark())
    cyl(r * 2.6, 0.02, (x, y, z + 0.01), steel(), bevel=0.004)


def bolts(points, y=-0.004, r=0.014):
    for x, z in points:
        cyl(r, 0.012, (x, y, z), steel(), rot=(math.pi / 2, 0, 0), sides=6, bevel=0.002)


PROFILE = [(0, -0.156), (0.012, -0.14), (-0.07, -0.108), (-0.083, -0.09), (-0.083, -0.066), (-0.07, -0.048), (0, -0.018), (0, 0.018), (-0.07, 0.048), (-0.083, 0.066), (-0.083, 0.09), (-0.07, 0.108), (0.012, 0.14), (0, 0.156)]


def rail(path, at=(0, 0, 0), width=1.0):
    """Viga de doble onda a lo largo de una línea de puntos (x, y, z)."""
    verts, faces, n = [], [], len(PROFILE)
    for i, p in enumerate(path):
        a, b = Vector(path[max(0, i - 1)]), Vector(path[min(len(path) - 1, i + 1)])
        d = (b - a).normalized()
        side = Vector((-d.y, d.x, 0)).normalized()
        for y, z in PROFILE:
            verts.append(tuple(Vector(p) + Vector(at) + side * y * width + Vector((0, 0, z * width))))
    for i in range(len(path) - 1):
        faces += [(i * n + k, (i + 1) * n + k, (i + 1) * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    obj = finish(mesh("viga", verts, faces), steel(), smooth=True)
    thick = obj.modifiers.new("grosor", "SOLIDIFY")
    thick.thickness = 0.008
    return obj


def cone(x, y=0.0, s=1.0, rot=0.0):
    o = mat("naranja", ORANGE, 0.42)
    box((0.42 * s, 0.42 * s, 0.045 * s), (x, y, 0.0225 * s), dark(), 0.02 * s, (0, 0, rot))
    top, low, h = 0.035 * s, 0.15 * s, 0.72 * s
    at = lambda t: low + (top - low) * t
    for a, b, m in ((0, 0.36, o), (0.36, 0.56, mat("lamina", WHITE, 0.3, coat=0.4)), (0.56, 0.7, o), (0.7, 0.82, mat("lamina", WHITE)), (0.82, 1, o)):
        cyl(at(a), h * (b - a), (x, y, 0.045 * s + h * (a + b) / 2), m, r2=at(b))


def slab(face):
    box((2.4, 1.8, 0.16), (0, 0, -0.085), mat("corte", "#7b7f82", 0.95, noise=0.8), 0.02)
    obj = prism([(-1.2, -0.9), (1.2, -0.9), (1.2, 0.9), (-1.2, 0.9)], 0.03, (0, 0, 0.0), asphalt(), (-math.pi / 2, 0, 0), 0.0, face, 0, True)
    obj.location.z = 0.025


# ---------- Productos ----------


def reglamentaria():
    post(-0.28, 2.0), post(0.62, 1.72, 0.3)
    sheet("velocidad", 0.78, 0.78, (0.62, 0.24, 1.36), shape=ngon(72, 0.39), rot=(0, 0, 0.12))
    prism([(x * 0.98, z * 0.98) for x, z in OCT], 0.02, (-0.28, 0, 1.5), steel(), (0, 0, 0), 0.004, "pare")
    bolts([(-0.28, 1.87), (-0.28, 1.13)])


def preventiva():
    post(0, 1.9), post(0.86, 1.1, 0.34)
    rhomb("curva", 1.2, (0, 0, 1.36))
    sheet("chevron", 0.5, 0.64, (0.86, 0.29, 0.86), 0.03, (0, 0, 0.14))
    bolts([(0, 1.78), (0, 0.94)])


def informativa():
    post(-0.55, 1.95, 0.06, 0.045), post(0.55, 1.95, 0.06, 0.045)
    sheet("destino", 1.87, 1.1, (0, 0, 1.38), 0.055)
    for z in (1.15, 1.62):
        box((1.8, 0.03, 0.05), (0, 0.035, z), steel(), 0.004)


def elevada():
    for x in (-1.75, 1.75):
        cyl(0.08, 2.5, (x, 0.2, 1.25), steel())
        cyl(0.2, 0.05, (x, 0.2, 0.025), steel(), bevel=0.01)
    for z in (1.95, 2.35):
        for y in (0.06, 0.34):
            cyl(0.032, 3.5, (0, y, z), steel(), rot=(0, math.pi / 2, 0), sides=24)
    for i in range(12):
        x0, x1 = -1.72 + i * 0.287, -1.72 + (i + 1) * 0.287
        a, b = ((x0, 1.95), (x1, 2.35)) if i % 2 else ((x0, 2.35), (x1, 1.95))
        d = Vector((b[0] - a[0], 0, b[1] - a[1]))
        cyl(0.017, d.length, ((a[0] + b[0]) / 2, 0.06, 2.15), steel(), rot=(0, math.atan2(d.x, d.z), 0), sides=16)
    sheet("portico1", 1.38, 0.92, (-0.82, -0.02, 2.02), 0.045)
    sheet("portico2", 1.38, 0.92, (0.82, -0.02, 2.02), 0.045)


def calle():
    post(0, 1.75, 0, 0.04)
    sheet("calle1", 1.5, 0.317, (0, -0.06, 1.48), 0.025)
    sheet("calle2", 1.5, 0.317, (0.05, 0.0, 1.1), 0.025, (0, 0, 0.95))
    ball(0.06, (0, 0, 1.79), steel())


def obra():
    for x, r in ((-0.42, -0.2), (0.42, 0.2)):
        box((0.045, 0.045, 1.25), (x * 0.86, 0.24, 0.6), steel(), 0.006, (-0.1, -r, 0))
    box((0.045, 0.045, 1.35), (0, 0.56, 0.62), steel(), 0.006, (-0.5, 0, 0))
    rhomb("obra", 1.25, (0, 0, 1.12), (-0.1, 0, 0))
    cone(0.92, -0.1, 1.05, 0.3), cone(-0.86, 0.42, 0.9, 0.1)


def poste():
    white = mat("plastico", "#f3f4f1", 0.35, coat=0.3)
    for x, y, rot in ((-0.62, 0.15, 0.1), (0.72, 0.35, -0.1)):
        prism(soft([(-0.06, 0), (0.06, 0), (0.06, 1.18), (-0.06, 1.28)], 0.03), 0.09, (x, y, 0), white, (0, 0, rot), 0.012)
        box((0.135, 0.105, 0.3), (x, y + 0.045, 0.98), dark(), 0.008, (0, 0, rot))
        box((0.06, 0.02, 0.17), (x, y - 0.012, 0.98), mat("captafaro", AMBER, 0.18, emit=0.35, coat=1), 0.008, (0, 0, rot))
    o = mat("naranja", ORANGE, 0.4)
    cyl(0.17, 0.05, (0.05, -0.1, 0.025), dark(), bevel=0.01)
    cyl(0.055, 0.95, (0.05, -0.1, 0.5), o, bevel=0.01)
    for z in (0.58, 0.8):
        cyl(0.058, 0.11, (0.05, -0.1, z), mat("lamina", WHITE, 0.3, coat=0.5))


def cono():
    for x in (-0.85, 0.35):
        box((0.06, 0.06, 1.1), (x, 0.15, 0.55), steel(), 0.006), box((0.07, 0.62, 0.05), (x, 0.15, 0.03), steel(), 0.01)
    for z in (0.5, 0.9):
        sheet("franjas", 1.75, 0.233, (-0.25, 0.09, z), 0.02, depth=0.03)
    cone(0.98, -0.1, 1.1, 0.2), cone(0.62, -0.62, 0.95, -0.2), cone(-0.95, -0.5, 0.95, 0.5)


def pavimento():
    slab("carril")


def ciclovia():
    slab("bici")


def bahias():
    slab("plazas")


def cebra():
    slab("cebra")


def tacha():
    box((2.0, 1.3, 0.1), (0, 0, -0.05), asphalt(), 0.01)
    box((2.0, 0.16, 0.012), (0, 0.3, 0.004), mat("pintura", WHITE, 0.6, noise=0.2), 0.0)
    white = mat("plastico", "#eceeea", 0.3, coat=0.5)
    for x, y, rot, color in ((-0.42, -0.18, 0.5, AMBER), (0.5, 0.02, 0.5, "#d3202b")):
        m = Matrix.Translation((x, y, 0.0)) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Scale(3.0, 4)
        body = mesh("tacha", [(-0.1, -0.1, 0), (0.1, -0.1, 0), (0.1, 0.1, 0), (-0.1, 0.1, 0), (-0.08, -0.045, 0.045), (0.08, -0.045, 0.045), (0.08, 0.045, 0.045), (-0.08, 0.045, 0.045)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
        finish(body, white, 0.008)
        body.matrix_world = m
        lens = mat(f"lente{color}", color, 0.12, emit=0.5, coat=1)
        for i in range(5):
            o = box((0.027, 0.008, 0.042), (0, 0, 0), lens, 0.002)
            o.matrix_world = m @ Matrix.Translation((-0.058 + i * 0.029, -0.0745, 0.0235)) @ Matrix.Rotation(math.radians(-50.7), 4, "X")


def barrera():
    shape = [(-0.3, 0), (0.3, 0), (0.3, 0.08), (0.13, 0.33), (0.085, 0.81), (-0.085, 0.81), (-0.13, 0.33), (-0.3, 0.08)]
    for i, x in enumerate((-1.02, 1.02)):
        o = prism(shape, 2.0, (x + 1.0, 0, 0), concrete(), (0, 0, math.pi / 2), 0.015)
        o.name = f"barrera{i}"
    for x in (-1.5, -0.55, 0.55, 1.5):
        box((0.16, 0.03, 0.08), (x, -0.125, 0.6), mat("captafaro", AMBER, 0.18, emit=0.35, coat=1), 0.008, (-0.1, 0, 0))


def amortiguador():
    prism(rounded(0.74, 0.92, 0.04), 0.06, (-1.36, 0, 0.5), mat("amarillo", AMBER, 0.4), (0, 0, -math.pi / 2), 0.01, "franjasnegras")
    for i in range(4):
        x = -0.98 + i * 0.5
        box((0.44, 0.62, 0.62), (x, 0, 0.5), mat("amarillo", AMBER, 0.42), 0.05, segments=5)
        box((0.05, 0.72, 0.82), (x + 0.25, 0, 0.47), steel(), 0.008)
    for y in (-0.345, 0.345):
        for z in (0.34, 0.66):
            box((2.1, 0.02, 0.17), (-0.2, y, z), steel(), 0.006)
    box((2.5, 0.16, 0.06), (-0.1, 0, 0.05), steel(), 0.01)
    box((0.9, 0.8, 0.95), (1.25, 0, 0.475), concrete(), 0.03)


def _rail_posts(xs, y=0.16):
    for x in xs:
        box((0.1, 0.012, 1.0), (x, y - 0.05, 0.45), steel(), 0.002), box((0.1, 0.012, 1.0), (x, y + 0.05, 0.45), steel(), 0.002), box((0.012, 0.1, 1.0), (x, y, 0.45), steel(), 0.002)
        box((0.14, 0.1, 0.34), (x, 0.05, 0.66), dark(), 0.01)


def guardavia():
    _rail_posts((-1.2, 0, 1.2))
    rail([(-1.75, 0, 0.66), (1.75, 0, 0.66)])
    for x in (-1.2, 0, 1.2):
        cyl(0.02, 0.02, (x, -0.01, 0.66), steel(), rot=(math.pi / 2, 0, 0), sides=6, bevel=0.003)
        box((0.07, 0.03, 0.09), (x + 0.3, -0.03, 0.66), mat("captafaro", AMBER, 0.18, emit=0.35, coat=1), 0.006)


def terminal():
    _rail_posts((0.1, 1.2))
    path = [(1.75, 0, 0.66), (0.2, 0, 0.66)] + [(0.2 - 1.55 * t, -0.18 * t * t, 0.66 - 0.56 * (t * t * (3 - 2 * t))) for t in [i / 16 for i in range(1, 17)]]
    rail(path[::-1])
    box((0.5, 0.4, 0.12), (-1.4, -0.2, 0.06), concrete(), 0.02)
    sheet("franjasnegras", 0.34, 0.45, (0.66, -0.1, 0.66), 0.03, depth=0.012)


def salida():
    wall = mat("muro", "#e7eaee", 0.8)
    sheet("salida", 1.7, 0.76, (0, 0, 0.7), 0.035, depth=0.03, emit=0.28, back=wall)
    for x in (-0.7, 0.7):
        cyl(0.012, 0.3, (x, 0.02, 1.2), steel())
    box((1.6, 0.1, 0.04), (0, 0.03, 1.36), steel(), 0.01)


def luminosa():
    box((1.78, 0.16, 0.84), (0, 0.085, 0.72), mat("aluminio", "#d4d9de", 0.3, 0.8), 0.03)
    sheet("luminosa", 1.66, 0.74, (0, -0.004, 0.72), 0.03, depth=0.01, emit=1.1)
    for x in (-0.6, 0.6):
        cyl(0.014, 0.4, (x, 0.085, 1.32), steel())
        cyl(0.05, 0.03, (x, 0.085, 1.52), steel(), bevel=0.006)


def seguridad():
    for i, f in enumerate(("casco", "riesgo", "prohibido", "extintor")):
        x, row = -0.36 + (i % 2) * 0.72, i // 2
        sheet(f, 0.66, 0.807, (x, 0, 1.38 - row * 0.87), 0.035, (0, 0, 0), 0.014, back=mat("pvc", "#eef0f2", 0.4))
        bolts([(x - 0.27, 1.38 - row * 0.87 + 0.34), (x + 0.27, 1.38 - row * 0.87 + 0.34)], r=0.01)
    box((1.6, 0.05, 1.86), (0, 0.045, 0.945), mat("tablero", "#d3dae2", 0.6), 0.02)


def mineria():
    for x in (-0.7, 0.7):
        box((0.1, 0.1, 2.0), (x, 0.08, 1.0), steel(), 0.01)
    sheet("mina", 1.95, 1.32, (0, 0, 1.3), 0.05, depth=0.03)
    cone(1.25, -0.15, 1.0, 0.3)


def tuberia():
    pipe = mat("tubo", "#c3c9cf", 0.35, 0.55)
    for z, f, y in ((0.95, "agua", 0.0), (0.42, "gas", -0.05)):
        cyl(0.19, 2.6, (0, y, z), pipe, rot=(0, math.pi / 2, 0), sides=96)
        for x in (-1.02, 1.02):
            cyl(0.265, 0.07, (x, y, z), steel(), rot=(0, math.pi / 2, 0), bevel=0.008)
            for k in range(8):
                a = k * math.pi / 4
                cyl(0.02, 0.1, (x, y + 0.228 * math.cos(a), z + 0.228 * math.sin(a)), dark(), rot=(0, math.pi / 2, 0), sides=6)
        # La banda envuelve medio tubo.
        n, r, w = 40, 0.1925, 1.2
        v = [(sx * w / 2, y - r * math.cos(t), z + r * math.sin(t)) for sx in (-1, 1) for t in [(-0.5 + k / n) * 1.75 for k in range(n + 1)]]
        band = mesh("banda", v, [(k, n + 1 + k, n + 2 + k, k + 1) for k in range(n)])
        uv = band.data.uv_layers.new()
        for poly in band.data.polygons:
            for loop in poly.loop_indices:
                i = band.data.loops[loop].vertex_index
                uv.data[loop].uv = (i // (n + 1), (i % (n + 1)) / n)
        finish(band, face_mat(f), smooth=True)
    box((0.12, 0.3, 1.3), (-1.2, 0.3, 0.65), dark(), 0.01), box((0.12, 0.3, 1.3), (1.2, 0.3, 0.65), dark(), 0.01)


def residuos():
    drum = mat("tambor", BLUE, 0.35, coat=0.4)
    cyl(0.42, 1.2, (0.62, 0.25, 0.6), drum, bevel=0.02)
    for z in (0.03, 0.42, 0.8, 1.18):
        cyl(0.437, 0.045, (0.62, 0.25, z), drum, bevel=0.015)
    rhomb("residuos", 1.05, (-0.3, -0.2, 0.545), (-0.12, 0, 0))


def orientacion():
    sheet("nivel", 2.2, 0.748, (0, 0, 0.95), 0.045, depth=0.05)
    for x in (-0.8, 0.8):
        cyl(0.014, 0.5, (x, 0.025, 1.56), steel())
    box((2.5, 0.22, 0.12), (0, 0.03, 1.86), concrete(), 0.01)


def tope():
    box((2.3, 1.5, 0.08), (0, 0, -0.045), asphalt(), 0.01)
    rubber = mat("caucho", "#1b1e21", 0.75, noise=0.15)
    shape = soft([(-0.1, 0), (0.1, 0), (0.07, 0.13), (-0.07, 0.13)], 0.012)
    prism(shape, 1.7, (0.85, -0.25, 0), rubber, (0, 0, math.pi / 2), 0.008)
    for x in (-0.66, -0.22, 0.22, 0.66):
        box((0.2, 0.01, 0.1), (x, -0.339, 0.066), mat("amarillo", AMBER, 0.4, coat=0.3), 0.004, (-0.23, 0, 0))
    tyre = mat("neumatico", "#15171a", 0.8)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.27, minor_radius=0.105, major_segments=96, minor_segments=32, location=(0.35, 0.26, 0.37), rotation=(0, math.pi / 2, 0))
    finish(bpy.context.object, tyre, smooth=True).scale = (1, 1, 1.15)
    cyl(0.2, 0.17, (0.35, 0.26, 0.37), mat("aluminio", "#d4d9de", 0.3, 0.8), rot=(0, math.pi / 2, 0), bevel=0.02)
    for k in range(5):
        a = k * 2 * math.pi / 5
        cyl(0.045, 0.19, (0.35, 0.26 + 0.11 * math.cos(a), 0.37 + 0.11 * math.sin(a)), dark(), rot=(0, math.pi / 2, 0))


def reductor():
    box((2.6, 1.7, 0.08), (0, 0, -0.045), asphalt(), 0.01)
    arc = [(-0.24, 0)] + [(-0.24 + 0.48 * t, 0.012 + 0.07 * math.sin(math.pi * t)) for t in [i / 16 for i in range(17)]] + [(0.24, 0)]
    for i in range(5):
        color = mat("amarillo", AMBER, 0.5, noise=0.1) if i % 2 == 0 else mat("caucho", "#1b1e21", 0.75, noise=0.15)
        prism(arc, 0.44, (-1.1 + i * 0.44 + 0.44, 0, 0), color, (0, 0, math.pi / 2), 0.004)
        for y in (-0.13, 0.13):
            cyl(0.022, 0.02, (-0.88 + i * 0.44, y, 0.065), steel(), sides=6)


def columna():
    box((0.62, 0.62, 2.1), (0, 0.1, 1.05), concrete(), 0.02)
    for side in ((0, -0.225, 0), (-0.325, 0.1, -math.pi / 2)):
        prism(rounded(0.68, 1.15, 0.03), 0.03, (side[0], side[1], 0.64), mat("caucho", "#1b1e21", 0.75), (0, 0, side[2]), 0.008, "franjasnegras")
    box((1.9, 1.5, 0.05), (0, 0, -0.03), concrete(), 0.01)


def bolardo():
    for x, y in ((-0.8, 0.25), (0, 0), (0.8, -0.25)):
        cyl(0.085, 0.95, (x, y, 0.475), mat("naranja", ORANGE, 0.4, coat=0.3))
        ball(0.085, (x, y, 0.95), mat("naranja", ORANGE))
        cyl(0.19, 0.04, (x, y, 0.02), dark(), bevel=0.012)
        for z in (0.58, 0.77):
            cyl(0.088, 0.1, (x, y, z), mat("lamina", WHITE, 0.3, coat=0.5))


def espejo():
    post(0.25, 1.9, 0.25, 0.04)
    box((0.06, 0.28, 0.06), (0.25, 0.14, 1.5), steel(), 0.006)
    rim = mat("naranja", ORANGE, 0.4, coat=0.3)
    cyl(0.56, 0.06, (0.0, 0.0, 1.4), rim, rot=(math.pi / 2, 0, 0.25), bevel=0.02)
    glass = mat("espejo", "#e4edf5", 0.04, 1.0)
    dome = ball(1.35, (0, 0, 0), glass, seg=128)
    dome.scale = (0.38, 0.1, 0.38)
    dome.location, dome.rotation_euler = (0, -0.02, 1.4), (0, 0, 0.25)
    # Algo que reflejar: una calle con su línea.
    for o in (box((6, 9, 0.02), (0, -6.2, -0.02), asphalt(), 0), box((0.14, 9, 0.03), (0, -6.2, -0.01), mat("pintura", WHITE, 0.6), 0), box((2, 2, 2.6), (-3.4, -5, 1.3), mat("edificio", "#c9772f", 0.8), 0), box((2, 3, 2), (3.6, -5.5, 1), mat("edificio2", BLUE, 0.8), 0)):
        o.visible_camera = False
        o.visible_shadow = False
        o["fuera"] = True


def medicion():
    post(-0.35, 1.9)
    rhomb("curva", 1.15, (-0.35, 0, 1.3))
    body = mat("equipo", "#eceff2", 0.35, coat=0.5)
    box((0.3, 0.62, 0.34), (0.34, -0.42, 1.2), body, 0.05, segments=6)
    box((0.3, 0.1, 0.26), (0.34, -0.09, 1.2), dark(), 0.03)
    box((0.11, 0.14, 0.42), (0.34, -0.5, 0.88), dark(), 0.04, (0.18, 0, 0), 5)
    box((0.03, 0.05, 0.1), (0.34, -0.43, 1.0), mat("amarillo", AMBER, 0.4), 0.01)
    sheet("lector", 0.24, 0.168, (0.34, -0.735, 1.24), 0.02, depth=0.01, emit=0.9)


def instalacion():
    box((0.62, 0.62, 0.2), (-0.15, 0.1, 0.1), concrete(), 0.02)
    post(-0.15, 1.85, 0.1, 0.04, 0.2)
    sheet("flecha", 0.95, 0.95, (-0.15, 0.04, 1.5), 0.05)
    alu = mat("aluminio", "#d4d9de", 0.3, 0.8)
    for x in (0.55, 0.95):
        box((0.05, 0.03, 1.75), (x, 0.2, 0.85), alu, 0.006, (-0.18, 0, 0)), box((0.05, 0.03, 1.7), (x, 0.62, 0.83), alu, 0.006, (0.3, 0, 0))
    for k in range(5):
        box((0.38, 0.1, 0.025), (0.75, 0.05 + 0.055 * k, 0.3 + k * 0.3), alu, 0.004)
    box((0.42, 0.2, 0.05), (0.75, 0.38, 1.7), mat("naranja", ORANGE, 0.4), 0.01)
    cone(-0.95, -0.25, 1.0, 0.2)
    box((0.42, 0.22, 0.2), (0.35, -0.4, 0.1), mat("maletin", BLUE, 0.4, coat=0.3), 0.02, (0, 0, 0.3))
    box((0.16, 0.03, 0.04), (0.35, -0.4, 0.22), dark(), 0.01, (0, 0, 0.3))


PRODUCTS = {f.__name__: f for f in (reglamentaria, preventiva, informativa, elevada, calle, obra, poste, cono, pavimento, ciclovia, bahias, cebra, tacha, barrera, amortiguador, guardavia, terminal, salida, luminosa, seguridad, mineria, tuberia, residuos, orientacion, tope, reductor, columna, bolardo, espejo, medicion, instalacion)}
VIEW = {n: (0.5, -1, 1.15) for n in ("pavimento", "ciclovia", "bahias", "cebra")} | {"tacha": (0.3, -1, 0.75), "tope": (0.5, -1, 0.5), "reductor": (0.5, -1, 0.62), "salida": (0.35, -1, 0.1), "luminosa": (0.35, -1, 0.05), "orientacion": (0.35, -1, 0.05), "seguridad": (0.3, -1, 0.25), "elevada": (0.35, -1, 0.02), "guardavia": (0.75, -1, 0.35), "terminal": (-0.55, -1, 0.35), "barrera": (-0.7, -1, 0.4), "amortiguador": (-0.8, -1, 0.45), "residuos": (0.3, -1, 0.25)}
FLOATING = ("salida", "luminosa", "orientacion")


def area(at, size, power, color="#ffffff", look=(0, 0, 0.8)):
    data = bpy.data.lights.new("foco", "AREA")
    data.size, data.energy, data.color = size, power, rgb(color)[:3]
    obj = bpy.data.objects.new("foco", data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


def world(strength, image="studio.exr", turn=0.0):
    w = bpy.data.worlds.new("mundo")
    bpy.context.scene.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    env = n.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(Path(bpy.utils.system_resource("DATAFILES")) / "studiolights" / "world" / image))
    mapping, coord = n.new("ShaderNodeMapping"), n.new("ShaderNodeTexCoord")
    mapping.inputs["Rotation"].default_value = (0, 0, turn)
    l.new(coord.outputs["Generated"], mapping.inputs["Vector"])
    l.new(mapping.outputs["Vector"], env.inputs["Vector"])
    l.new(env.outputs["Color"], n["Background"].inputs["Color"])
    n["Background"].inputs["Strength"].default_value = strength


def frame(direction, lens=75, margin=1.07):
    s = bpy.context.scene
    cam = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    bpy.context.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = lens
    cam.rotation_euler = Vector([-c for c in direction]).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    coords, low, high = [], Vector((9, 9, 9)), Vector((-9, -9, -9))
    for o in s.objects:
        if o.type == "MESH" and not o.get("fuera"):
            for c in o.bound_box:
                p = o.matrix_world @ Vector(c)
                coords += list(p)
                low, high = Vector(map(min, low, p)), Vector(map(max, high, p))
    at, _ = cam.camera_fit_coords(dg, coords)
    middle = (low + high) / 2
    cam.location = middle + (Vector(at) - middle) * margin
    return cam


def product(name):
    s = scene()
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = 1000, 800
    PRODUCTS[name]()
    world(0.55)
    area((-2.6, -3.2, 4.2), 2.6, 190, "#fff7ec")
    area((3.4, -2.0, 2.4), 2.2, 70, "#dbe8ff")
    area((0.5, 3.4, 3.2), 2.0, 130)
    cam = frame(VIEW.get(name, (0.42, -1, 0.3)))
    cam.data.dof.use_dof = False
    if name not in FLOATING:
        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.17 if name in ("pavimento", "ciclovia", "bahias", "cebra") else -0.101 if name == "tacha" else -0.086 if name in ("tope", "reductor") else -0.056 if name == "columna" else 0))
        floor = bpy.context.object
        floor.is_shadow_catcher = True
        floor["fuera"] = True
    s.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)


# ---------- Portada: una curva al anochecer ----------


def road(name):
    lit = name == "via-faros"
    random.seed(7)
    s = scene()
    s.render.resolution_x, s.render.resolution_y = 2400, 1250
    s.view_settings.exposure = 0.15
    center = lambda y: 0.0052 * max(0, y - 12) ** 2  # se abre a la derecha
    ys = [i * 1.5 for i in range(-8, 90)]

    def ribbon(a, b, z, material, y0=-12, y1=134, on=None, off=0):
        v, f = [], []
        for y in [q for q in ys if y0 <= q <= y1]:
            if on and (y % (on + off)) >= on:
                continue
            i = len(v)
            for q in (y, y + 1.5):
                v += [(center(q) + a, q, z), (center(q) + b, q, z)]
            f.append((i, i + 1, i + 3, i + 2))
        return finish(mesh("cinta", v, f), material)

    paint = mat("pintura", "#e9ebe6", 0.55, noise=0.15)
    ribbon(-5.2, 5.2, 0.0, asphalt())
    ribbon(-4.75, -4.6, 0.012, paint), ribbon(4.6, 4.75, 0.012, paint)
    ribbon(-0.1, 0.1, 0.012, mat("pintura-ambar", AMBER, 0.5, noise=0.15), on=4.5, off=6)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=140, y_subdivisions=140, size=420, location=(40, 170, -0.06))
    land = bpy.context.object
    for v in land.data.vertices:
        x, y = v.co.x + 40, v.co.y + 170
        d = max(0, abs(x - center(min(y, 130))) - 9)
        v.co.z = -0.03 + min(1, d / 60) * (7 * math.sin(x * 0.045 + 1.3) * math.cos(y * 0.031) + 8 + 5 * math.sin(x * 0.11 + y * 0.07)) * min(1, max(0, y - 10) / 90) * (1.25 if x < 0 else 0.9)
    finish(land, mat("campo", "#6b5f4c", 0.95, noise=0.6), smooth=True)

    glow = 0.95 if lit else 0.03
    # Chevrones por el borde exterior de la curva.
    for y in (26, 33, 40, 47, 54, 61, 68):
        x = center(y) - 7.0
        post(x, 2.3, y + 0.05, 0.04)
        sheet("chevron", 1.0, 1.28, (x, y, 1.75), 0.05, (0, 0, -0.12), emit=glow)
    post(9.3, 3.4, 14.05, 0.05)
    rhomb("curva", 1.7, (9.3, 14, 2.7), (0, 0, 0.3), glow)
    for x in (6.9, 11.1):
        post(x, 6.2, 27.8, 0.1)
    sheet("destino", 6.4, 3.76, (9.0, 27, 4.9), 0.18, (0, 0, 0.12), emit=glow)
    spots = mat("captafaro-noche", AMBER, 0.2, emit=7 if lit else 0.03)
    red = mat("captafaro-rojo", "#ff5a2a", 0.2, emit=5 if lit else 0.03)
    rail([(center(y) - 5.9, y, 0.66) for y in [q * 1.5 for q in range(-2, 70)]], width=1.2)
    for y in range(0, 104, 4):
        box((0.12, 0.12, 1.0), (center(y) - 6.1, y, 0.42), steel(), 0.0)
        box((0.03, 0.11, 0.15), (center(y) - 5.78, y, 0.68), spots, 0.0)
    for y in range(4, 110, 8):
        box((0.12, 0.16, 0.05), (center(y), y, 0.03), spots, 0.0)
        for side in (-1, 1):
            box((0.1, 0.12, 0.045), (center(y) + side * 4.45, y + 3, 0.03), red if side < 0 else spots, 0.0)
    for y in range(14, 100, 9):
        box((0.12, 0.1, 1.05), (center(y) + 5.9, y, 0.52), mat("plastico", "#f3f4f1", 0.4), 0.02)
        box((0.13, 0.11, 0.24), (center(y) + 5.9, y, 0.84), dark(), 0.0)
        box((0.07, 0.03, 0.15), (center(y) + 5.9, y - 0.06, 0.84), spots, 0.0)

    w = bpy.data.worlds.new("cielo")
    s.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    coord, split, ramp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeValToRGB")
    l.new(coord.outputs["Generated"], split.inputs["Vector"])
    l.new(split.outputs["Z"], ramp.inputs["Fac"])
    stops = [(0.0, "#f29a4e"), (0.045, "#c9785f"), (0.12, "#4f5f8c"), (0.3, "#1a315e"), (0.75, "#0a1630")]
    while len(ramp.color_ramp.elements) < len(stops):
        ramp.color_ramp.elements.new(0.5)
    for e, (p, c) in zip(ramp.color_ramp.elements, stops):
        e.position, e.color = p, rgb(c)
    l.new(ramp.outputs["Color"], n["Background"].inputs["Color"])
    n["Background"].inputs["Strength"].default_value = 0.8
    if lit:
        for x in (1.75, 3.15):
            data = bpy.data.lights.new("faro", "SPOT")
            data.energy, data.spot_size, data.spot_blend, data.color, data.shadow_soft_size = 26000, math.radians(74), 1.0, (1, 0.93, 0.8), 0.12
            lamp = bpy.data.objects.new("faro", data)
            bpy.context.collection.objects.link(lamp)
            lamp.location = (x, -5.5, 0.75)
            lamp.rotation_euler = (Vector((center(40) * 0.6 + 0.5, 40, 0.3)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    bpy.context.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = 36
    cam.location = (2.2, -7.5, 1.75)
    cam.rotation_euler = (Vector((2.6, 30, 3.7)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)


# ---------- Mascota ----------


def mascot():
    """Robot con casco y chaleco. Los nombres de los grupos los usa `components/robot.ts`."""
    s = scene()
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = 1000
    shell = mat("carcasa", "#f5f7fa", 0.22, coat=0.8)
    joint = mat("junta", "#2a3644", 0.45)
    visor = mat("visor", "#08111e", 0.06, coat=1)
    blue = mat("azul", BLUE, 0.3, coat=0.7)
    strip = mat("reflectante", "#eef1f4", 0.25, 0.3)
    amber = mat("ambar", AMBER, 0.3, coat=0.6)
    light = mat("luz", "#7fd0ff", 0.3, emit=3.2)

    def group(name, at, parent=None):
        g = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(g)
        g.location = at
        g.parent = parent
        return g

    def add(obj, parent, bake=True):
        obj.parent = parent
        return obj

    def blob(size, at, material, r, parent, rot=(0, 0, 0)):
        return add(box(size, at, material, r, rot, 8), parent)

    body = group("robot", (0, 0, 0))
    head = group("cabeza", (0, 0, 1.18), body)
    # Cuerpo: torso redondeado con chaleco azul y dos bandas reflectantes.
    add(ball(0.46, (0, 0, 0.52), shell, (1, 0.86, 1.02)), body)
    vest = add(ball(0.475, (0, 0, 0.52), blue, (1, 0.86, 0.98)), body)
    vest.data.materials.clear()
    vest.data.materials.append(blue), vest.data.materials.append(strip), vest.data.materials.append(shell)
    for p in vest.data.polygons:
        # Por meridianos y paralelos, para que los cortes salgan rectos.
        z, turn = p.center.z, abs(math.degrees(math.atan2(p.center.x, -p.center.y)))
        p.material_index = 2 if (z > 0.3 or z < -0.34 or turn < 5.5) else 1 if (-0.17 < z < -0.07 or (22 < turn < 33 and z > -0.07)) else 0
    add(ball(0.05, (0, -0.395, 0.66), amber, (1, 0.5, 1)), body)
    add(cyl(0.17, 0.16, (0, 0, 0.99), joint, bevel=0.02), body)
    # Base: no camina, flota sobre un apoyo.
    add(cyl(0.2, 0.1, (0, 0, 0.06), joint, r2=0.27, bevel=0.02), body)
    # Cabeza y visor.
    blob((1.12, 0.9, 0.8), (0, 0, 0.26), shell, 0.33, head)
    face = blob((0.9, 0.2, 0.5), (0, -0.385, 0.22), visor, 0.095, head)
    face.modifiers["canto"].segments = 8
    for x in (-0.58, 0.58):
        add(cyl(0.15, 0.09, (x, 0, 0.24), blue, rot=(0, math.pi / 2, 0), bevel=0.02), head)
        add(cyl(0.085, 0.13, (x, 0, 0.24), joint, rot=(0, math.pi / 2, 0), bevel=0.01), head)
    for side, x in (("ojo-izq", -0.19), ("ojo-der", 0.19)):
        eye = group(side, (x, -0.49, 0.25), head)
        add(ball(0.072, (0, 0, 0), light, (0.85, 0.22, 1.25), 32), eye)
    smile = bpy.data.curves.new("sonrisa", "CURVE")
    smile.dimensions, smile.bevel_depth, smile.bevel_resolution = "3D", 0.014, 4
    sp = smile.splines.new("POLY")
    sp.points.add(12)
    for i, p in enumerate(sp.points):
        t = -1 + i / 6
        p.co = (t * 0.085, -0.497, 0.075 + 0.035 * t * t, 1)
    smile.use_fill_caps = True
    o = bpy.data.objects.new("sonrisa", smile)
    bpy.context.collection.objects.link(o)
    smile.materials.append(light)
    o.parent = head
    # Casco con ala, nervio y la baliza de la marca.
    dome = ball(0.56, (0, 0.02, 0.5), blue, (1, 0.9, 0.72))
    for v in dome.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    add(dome, head)
    add(cyl(0.6, 0.05, (0, -0.02, 0.5), blue, bevel=0.022), head).scale = (1, 0.95, 1)
    brim = add(cyl(0.44, 0.045, (0, -0.24, 0.495), blue, bevel=0.02), head)
    brim.scale = (1, 0.95, 1)
    ridge = ball(0.57, (0, 0.02, 0.5), strip, (0.13, 0.93, 0.775))
    for v in ridge.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    add(ridge, head)
    add(cyl(0.085, 0.05, (0, -0.485, 0.66), strip, rot=(math.radians(68), 0, 0), bevel=0.01), head)
    add(cyl(0.055, 0.07, (0, -0.492, 0.663), amber, rot=(math.radians(68), 0, 0), bevel=0.012), head)
    for name, x in (("brazo-izq", -1), ("brazo-der", 1)):
        arm = group(name, (x * 0.5, 0, 0.74), body)
        add(ball(0.13, (0, 0, 0), joint), arm)
        add(cyl(0.085, 0.26, (x * 0.05, 0, -0.16), shell, bevel=0.02, rot=(0, -x * 0.25, 0)), arm)
        add(ball(0.125, (x * 0.09, -0.01, -0.35), blue, (1, 1, 1.1)), arm)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.export_scene.gltf(filepath=str(OUT / "mascota.glb"), export_apply=True, export_yup=True, export_draco_mesh_compression_enable=False, export_texcoords=False)
    # Retrato de saludo, para cuando no hay 3D y para las pantallas vacías.
    bpy.data.objects["brazo-der"].rotation_euler = (0.25, -2.35, 0)
    bpy.data.objects["cabeza"].rotation_euler = (0, 0.07, -0.1)
    body.rotation_euler = (0, 0, 0.3)
    world(0.7)
    area((-2.4, -3.2, 3.8), 2.4, 160, "#fff7ec")
    area((3.2, -1.6, 2.2), 2.0, 80, "#dbe8ff")
    area((0.5, 3.2, 3.0), 2.0, 160)
    frame((0, -1, 0.12), margin=1.03)
    s.render.filepath = str(OUT / "mascota.png")
    bpy.ops.render.render(write_still=True)


for item in ARGS[2:] or list(PRODUCTS):
    mascot() if item == "mascota" else road(item) if item.startswith("via-") else product(item)
    print("listo", item, flush=True)
