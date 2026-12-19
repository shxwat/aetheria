"""Generate Aetheria's architectural library. Run with Blender --background --python."""

import itertools
import random
import subprocess
import tempfile
from math import cos, pi, sin, sqrt
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)
if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
WOOD = ["623a29", "754931", "835639", "553329", "916345"]
TRIM = ["ba8958", "b07e50", "c99b64"]
STONE = ["b7aaa0", "c5b5a3", "d1bda7", "a2978d", "baa998", "c3b7ad"]
DARKSTONE = ["807c78", "938880", "9f9486", "aaa18d"]
SLATE = ["335b65", "396b70", "467679", "487d7d", "527f80", "44696e", "567d78", "456375"]
CLAY = ["a35440", "b36848", "a9624b", "bc7553", "985f4b", "b56c54"]
PLUM = ["6d586d", "756274", "655467", "836a78", "6c6071", "876b75"]
IVORY = ["e9d6ad", "dfcaa4", "ebd6b5", "d7bf9d"]
GOLD = ["ce9d4d", "d3ab61", "b98d4e"]
GREEN = ["536e3b", "617c40", "778841", "818f46", "485f39"]
FLOWER = ["d45f85", "dc7897", "ecc18e", "bd80ae", "d76576"]
LO = False
V, F, COLORS, M = [], [], [], []
mats = []
for name, glow in [("Paint, stone and timber", False), ("Amber glass", True)]:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    p = nodes.get("Principled BSDF")
    col = nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Color"
    mat.node_tree.links.new(col.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.83
    if glow:
        p.inputs["Emission Color"].default_value = (1.0, 0.46, 0.11, 1.0)
        p.inputs["Emission Strength"].default_value = 0.65
    mats.append(mat)

glass = bpy.data.materials.new("Conservatory glazing")
glass.use_nodes = True
glass.surface_render_method = "DITHERED"
glass_bsdf = glass.node_tree.nodes.get("Principled BSDF")
glass_bsdf.inputs["Base Color"].default_value = (0.37, 0.70, 0.55, 1)
glass_bsdf.inputs["Roughness"].default_value = 0.24
glass_bsdf.inputs["Alpha"].default_value = 0.31
mats.append(glass)


# Each trade has its own metre-scaled UVs and photographed surface in the engine.
def lin(v):
    return ((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92


palette_material = {}
for name, colors in [
    ("Ashlar", STONE + DARKSTONE + ["d4c2ae"]),
    ("Timber", WOOD + TRIM),
    ("Slate", SLATE + CLAY + PLUM),
    ("Limewash", IVORY),
]:
    family = set(colors)
    for color in sorted(family):
        material = mats[0].copy()
        material.name = f"{name} #{color}"
        shader = material.node_tree.nodes.get("Principled BSDF")
        for link in list(material.node_tree.links):
            if link.to_node == shader and link.to_socket == shader.inputs["Base Color"]:
                material.node_tree.links.remove(link)
        srgb = [int(color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
        shader.inputs["Base Color"].default_value = tuple(lin(value) for value in srgb) + (1.0,)
        index = len(mats)
        mats.append(material)
        palette_material[color] = index


def shape(points, faces, color, mat=0):
    if isinstance(color, list):
        color = random.choice(color)
    if mat == 0:
        mat = palette_material.get(color, 0)
    c = tuple(lin(int(color[i : i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)
    base = len(V)
    V.extend((x, -z, y) for x, y, z in points)
    F.extend(tuple(i + base for i in face) for face in faces)
    COLORS.extend([c] * len(points))
    M.extend([mat] * len(faces))


def extrude(poly, direction, color, mat=0):
    n = len(poly)
    pts = [Vector(p) for p in poly]
    shape(
        pts + [p + Vector(direction) for p in pts],
        [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
        + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)],
        color,
        mat,
    )


def box(x, y, z, w, h, d, c):
    # Every box is a hair larger than the last few so flush faces never share a plane (no z-fighting).
    e = 0.0015 * (1 + len(F) % 5)
    w += e
    h += e
    d += e
    extrude(
        [
            (x - w / 2, y - h / 2, z - d / 2),
            (x + w / 2, y - h / 2, z - d / 2),
            (x + w / 2, y - h / 2, z + d / 2),
            (x - w / 2, y - h / 2, z + d / 2),
        ],
        (0, h, 0),
        c,
    )


def beam(a, b, width, c, n=4, deep=None):
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.96 else Vector((1, 0, 0))
    u = axis.cross(ref).normalized()
    v = axis.cross(u).normalized()
    pts = [
        a
        + u * (width * 0.5 * cos((i + 0.5) * 2 * pi / n) / cos(pi / n))
        + v * ((deep or width) * 0.5 * sin((i + 0.5) * 2 * pi / n) / cos(pi / n))
        for i in range(n)
    ]
    extrude(pts, b - a, c)


def rings(x, z, levels, c, sides=10, twist=0):
    pts = []
    for y, r in levels:
        pts.extend(
            (x + r * cos(2 * pi * i / sides + twist), y, z + r * sin(2 * pi * i / sides + twist))
            for i in range(sides)
        )
    faces = [tuple(reversed(range(sides)))]
    for k in range(len(levels) - 1):
        for j in range(sides):
            a = k * sides + j
            b = k * sides + (j + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(pts) - sides, len(pts))))
    shape(pts, faces, c)


def sign(x, y, z, name):
    # Carved heraldic emblem with a brass lozenge and twisted hanging bracket.
    beam((x, y + 0.7, z - 0.3), (x, y + 0.7, z + 0.65), 0.09, WOOD)
    for dz in (0.12, 0.53):
        beam((x, y + 0.67, z + dz), (x, y + 0.40, z + dz), 0.038, GOLD)
    poly = [
        (x, y + 0.40, z),
        (x, y + 0.40, z + 0.63),
        (x, y - 0.12, z + 0.63),
        (x, y - 0.25, z + 0.30),
        (x, y - 0.12, z),
    ]
    extrude(poly, (0.085, 0, 0), "405858")
    extrude(
        [
            (x + 0.09, y + 0.30, z + 0.32),
            (x + 0.09, y + 0.10, z + 0.52),
            (x + 0.09, y - 0.07, z + 0.32),
            (x + 0.09, y + 0.10, z + 0.13),
        ],
        (0.012, 0, 0),
        GOLD,
    )


def frame(x, y, z, normal, width, height, door=False, castle=False, flowers=False):
    # Local arched facade unit, tangent u and outward v.
    nx, nz = normal

    def p(u, h, v):
        return (x + nz * u + nx * v, y + h, z - nx * u + nz * v)

    def bar(a, b, w, c):
        beam(p(*a), p(*b), w, c)

    r = width / 2
    spring = height - r
    segments = 4 if LO else 10
    rim = [(-r, 0), (r, 0), (r, spring)] + [
        (r * cos(i * pi / segments), spring + r * sin(i * pi / segments))
        for i in range(1, segments + 1)
    ]
    extrude(
        [p(u, h, 0.025) for u, h in rim],
        (nx * 0.075, 0, nz * 0.075),
        WOOD if door else "ffc674",
        0 if door else 1,
    )
    sides = (
        [(-r, 0), (-r, spring)]
        + [
            (r * cos(pi - i * pi / segments), spring + r * sin(pi - i * pi / segments))
            for i in range(1, segments + 1)
        ]
        + [(r, 0)]
    )
    trim = STONE if castle else WOOD
    for (u, h), (v, k) in itertools.pairwise(sides):
        bar((u, h, 0.12), (v, k, 0.12), 0.17 if door or castle else 0.105, trim)
    if LO:
        if not door:
            bar((0, 0, 0.12), (0, height, 0.12), 0.067, WOOD)
        if flowers:
            bar((-r, -0.18, 0.22), (r, -0.18, 0.22), 0.26, WOOD)
        return
    # Cut voussoirs on the arch, each with a mortar joint and a deeper keystone.
    if castle:
        for i in range(11):
            a, b = pi * (i + 0.022) / 11, pi * (i + 0.978) / 11
            outer = r + (0.215 if i == 5 else 0.153)
            arc = [
                p(rad * cos(t), spring + rad * sin(t), 0.15)
                for rad, t in [(r - 0.048, a), (outer, a), (outer, b), (r - 0.048, b)]
            ]
            depth = 0.115 if i == 5 else 0.073
            extrude(arc, (nx * depth, 0, nz * depth), STONE)
        for side in (-1, 1):
            for h in (0, spring):
                bar((side * r - 0.114, h, 0.16), (side * r + 0.114, h, 0.16), 0.144, STONE)
            bar(
                (side * (r + 0.054), 0.03, 0.183), (side * (r + 0.054), spring, 0.183), 0.084, STONE
            )
    if door:
        # Wrought strap hinges with pinned ends and tapered spear points.
        for h in (0.36, spring * 0.8):
            u = -r + 0.04
            bar((u, h, 0.20), (u + r * 0.87, h, 0.20), 0.057, "38332a")
            tip = [
                p(u + r * f, h + dh, 0.188)
                for f, dh in [(0.71, 0), (0.88, 0.074), (1.1, 0), (0.88, -0.074)]
            ]
            extrude(tip, (nx * 0.04, 0, nz * 0.04), "494438")
            for f in (0.14, 0.62):
                beam(p(u + r * f, h, 0.22), p(u + r * f, h, 0.249), 0.036, GOLD, 6)
        for i in range(1, 7):
            u = (i / 7 - 0.5) * width
            bar(
                (u, 0.04, 0.11),
                (u, spring + sqrt(max(0, r * r - u * u)) - 0.05, 0.11),
                0.032,
                "553c31",
            )
        for h in (0.29, spring * 0.70):
            bar((-r + 0.06, h, 0.15), (r - 0.06, h, 0.15), 0.075, TRIM)
        a = p(r * 0.55, 0.85, 0.18)
        rings(a[0], a[2], [(a[1] - 0.045, 0.05), (a[1] + 0.045, 0.05)], GOLD, 6)
    else:
        for u in [0] if width < 1.3 else [-r * 0.34, r * 0.34]:
            bar((u, 0.01, 0.12), (u, spring + sqrt(r * r - u * u), 0.12), 0.053, WOOD)
        bar((-r, spring * 0.62, 0.12), (r, spring * 0.62, 0.12), 0.055, WOOD)
        bar((-r, spring, 0.12), (r, spring, 0.12), 0.05, WOOD)
        for ang in (pi / 4, 3 * pi / 4):
            bar((0, spring, 0.12), (r * cos(ang), spring + r * sin(ang), 0.12), 0.045, WOOD)
        bar((-r - 0.13, -0.07, 0.1), (r + 0.13, -0.07, 0.1), 0.16, TRIM if not castle else STONE)
        if castle:
            # Paired leaded lancets below a small circular rose.
            for side in (-1, 1):
                for i in range(6):

                    def shoulder(j, side=side):
                        a = pi * j / 6
                        return (
                            side * r * 0.45 + r * 0.435 * cos(a),
                            spring - 0.016 + r * 0.43 * sin(a),
                            0.146,
                        )

                    bar(shoulder(i), shoulder(i + 1), 0.023, "453e33")
            for i in range(10):

                def rose(j):
                    a = 2 * pi * j / 10
                    return (0.19 * r * cos(a), spring + r * (0.60 + 0.19 * sin(a)), 0.158)

                bar(rose(i), rose(i + 1), 0.021, GOLD)
        if flowers:
            bar((-r, -0.18, 0.22), (r, -0.18, 0.22), 0.26, WOOD)
            for dh in (-0.28, -0.10):
                bar((-r, dh, 0.36), (r, dh, 0.36), 0.043, TRIM)
            for side in (-1, 1):
                u = side * r * 0.68
                bar((u, -0.43, 0.045), (u, -0.24, 0.31), 0.068, WOOD)
                bar((u, -0.30, 0.368), (u, -0.065, 0.368), 0.038, "42382f")


def roof(x, z, w, d, eave, rise, pal, skew=0.17):
    # Concave swept eaves; each shingle has a beveled, clipped lower edge.
    half = w / 2
    dz = d / 2

    def at(side, t, depth, lift=0):
        return (
            x + side * half * (1 - t) + skew * t,
            eave + 0.36 * t * rise + 0.64 * t * t * rise + 0.16 * (abs(depth) / dz) ** 4 + lift,
            z + depth,
        )

    for s in (-1, 1):
        steps = 3 if LO else 8
        for j in range(steps):
            a, b = j / steps, (j + 1) / steps
            for seg in range(steps):
                l = -dz + d * seg / steps
                r = l + d / steps
                extrude([at(s, a, l), at(s, a, r), at(s, b, r), at(s, b, l)], (0, -0.11, 0), pal[0])
        if not LO:
            rows = max(4, round(rise / 0.36))
            cols = max(5, round(d / 0.49))
            for j in range(rows):
                t = j / rows
                top = min(1, (j + 1.23) / rows)
                for k in range(-1, cols):
                    left = max(-dz, -dz + (k + 0.5 * (j % 2)) * d / cols)
                    right = min(dz, -dz + (k + 1 + 0.5 * (j % 2)) * d / cols)
                    if right - left < 0.08:
                        continue
                    bevel = min(0.055, (right - left) * 0.17)
                    poly = [
                        at(s, t, left + bevel, 0.083),
                        at(s, t, right - bevel, 0.083),
                        at(s, t + 0.014, right, 0.081),
                        at(s, top, right - 0.009, 0.019),
                        at(s, top, left + 0.009, 0.019),
                        at(s, t + 0.014, left, 0.081),
                    ]
                    extrude(poly, (0, -0.041, 0), pal)
        for end in (-dz, dz):
            for j in range(6):
                a, b = j / 6, (j + 1) / 6
                beam(at(s, a, end, 0.035), at(s, b, end, 0.035), 0.195, TRIM)
    beam(at(1, 1, -dz - 0.14, 0.07), at(1, 1, dz + 0.14, 0.07), 0.19, WOOD, 8)


def cottage(typ=0, w=6, d=5):
    h = [3.65, 4.2, 3.85][typ]
    rise = [2.9, 3.35, 2.7][typ]
    pal = [SLATE, CLAY, PLUM][typ]
    z = 0
    box(0, 0.31, 0, w + 0.13, 0.62, d + 0.13, DARKSTONE)
    # Slightly overhanging upper storey.
    box(0, 1.35, 0, w - 0.12, 2.0, d - 0.12, IVORY)
    box(0, (h + 2.15) / 2, 0, w, h - 2.15, d, IVORY)
    for side in (-1, 1):
        z = side * (d / 2 + 0.018)
        half = (w + 1) / 2

        def gable_y(xx, half=half):
            t = (half - abs(xx)) / (half - (0.17 if xx > 0 else -0.17))
            return h + 0.14 + (0.36 * t + 0.64 * t * t) * rise

        xxline = [w / 2 - i * w / 12 for i in range(13)]
        gable = [(-w / 2, h - 0.02, z), (w / 2, h - 0.02, z)] + [
            (xx, gable_y(xx), z) for xx in xxline
        ]
        extrude(gable, (0, 0, -side * 0.16), IVORY)
        for yy in (0.57, 2.12, h - 0.085):
            box(0, yy, z, w + 0.12, 0.16, 0.19, WOOD)
        # Corner posts stand 1 cm proud of the side walls instead of sharing their plane.
        for xx in (-w / 2 + 0.07, -w * 0.245, w * 0.245, w / 2 - 0.07):
            box(xx, (h + 0.5) / 2, z, 0.16, h - 0.5, 0.18, WOOD)
        for xx in (-w * 0.35, w * 0.35):
            beam((xx - 0.38, 2.18, z), (xx + 0.38, h - 0.14, z), 0.12, WOOD)
        for xx in (-0.65, 0, 0.65):
            top = gable_y(xx) - 0.10
            box(xx, (h + top) / 2, z, 0.12, top - h, 0.14, WOOD)
        frame(0, 0.49, z, (0, side), 1.1, 1.93, door=True)
        for xx in (-w * 0.34, w * 0.34):
            frame(xx, 0.94, z, (0, side), 0.92, 1.10, flowers=True)
        frame(0.12, h + 0.22, z, (0, side), 0.78, 1.00)
    for side in (-1, 1):
        xx = side * w / 2
        for yy in (0.57, 2.12, h - 0.09):
            box(xx, yy, 0, 0.18, 0.16, d, WOOD)
        for zz in (-d * 0.34, 0, d * 0.34):
            box(xx, (h + 0.5) / 2, zz, 0.17, h - 0.5, 0.15, WOOD)
        for zz in (-d * 0.23, d * 0.23):
            frame(xx, 0.98, zz, (side, 0), 0.92, 1.09, flowers=True)
    # Plinth courses, rounded edges simulated by individual protruding stones.
    if not LO:
        for side in (-1, 1):
            for row in range(2):
                for i in range(9):
                    box(
                        (i - 4) * w / 9,
                        0.14 + 0.28 * row,
                        side * (d / 2 + 0.052),
                        w / 9 - 0.032,
                        0.24,
                        0.14,
                        DARKSTONE,
                    )
    roof(0, 0, w + 1.0, d + 0.95, h + 0.11, rise, pal)
    for side in (-1, 1):
        dz = (-0.16 if side == -1 else 0.15) * d
        yf = h + 0.71
        xx = side * (w * 0.38)
        # Front wall, gable and pitched roof project at right angles to the main ridge.
        outline = [
            (xx, yf - 0.29, dz - 0.80),
            (xx, yf - 0.29, dz + 0.80),
            (xx, yf + 0.77, dz + 0.80),
            (xx, yf + 1.67, dz),
            (xx, yf + 0.77, dz - 0.8),
        ]
        extrude(outline, (-side * 1.55, 0, 0), IVORY)
        frame(xx, yf - 0.08, dz, (side, 0), 0.82, 1.08)
        for edge in (-1, 1):
            zedge = dz + edge * 0.96
            roofplane = [
                (xx + side * 0.18, yf + 0.69, zedge),
                (xx - side * 1.6, yf + 0.69, zedge),
                (xx - side * 1.6, yf + 1.75, dz),
                (xx + side * 0.18, yf + 1.75, dz),
            ]
            extrude(roofplane, (0, -0.10, 0), pal)
            beam(roofplane[0], roofplane[3], 0.12, TRIM)
            box(xx, yf + 0.13, dz + edge * 0.76, 0.14, 1.14, 0.12, WOOD)
        beam((xx + side * 0.20, yf + 1.77, dz), (xx - side * 1.65, yf + 1.77, dz), 0.11, WOOD)
    if typ != 2:
        z = d * 0.5 + 0.02
        for xx in (-1.15, 1.15):
            beam((xx, 0.16, z + 0.83), (xx, 2.61, z + 0.83), 0.135, WOOD)
            beam((xx, 2.05, z + 0.83), (xx * 0.66, 2.54, z + 0.83), 0.11, WOOD)
        roof(0, z + 0.39, 2.83, 1.46, 2.58, 0.90, pal, 0)
    else:
        # A gallery with projecting knee braces and a balcony over the entrance.
        z = d * 0.5 + 0.40
        box(0, 2.65, z, 4.80, 0.19, 0.94, WOOD)
        for xx in (-2.15, -0.83, 0.83, 2.15):
            beam((xx, 1.85, z - 0.4), (xx, 2.54, z + 0.40), 0.16, WOOD)
        for j in range(15):
            xx = (j - 7) * 0.30
            beam((xx, 2.75, z + 0.42), (xx, 3.43, z + 0.42), 0.07, TRIM)
        box(0, 3.44, z + 0.42, 4.55, 0.13, 0.14, WOOD)
    if not LO:
        for side in (-1, 1):
            for xx in (-w * 0.34, w * 0.34):
                for edge in (-1, 1):
                    pos = xx + edge * 0.64
                    box(pos, 1.43, side * (d / 2 + 0.13), 0.25, 0.96, 0.09, WOOD)
                    for i in range(6):
                        yy = 1.185 + i * 0.097
                        beam(
                            (pos - 0.112, yy, side * (d / 2 + 0.186)),
                            (pos + 0.112, yy, side * (d / 2 + 0.186)),
                            0.062,
                            WOOD,
                        )
                    for yy in (1.09, 1.75):
                        box(pos, yy, side * (d / 2 + 0.2), 0.26, 0.06, 0.06, TRIM)
    if not LO:
        for dx in (-0.148, 0.148):
            cx, cz = -w * 0.26 + dx, -d * 0.21
            rings(
                cx,
                cz,
                [(h + 2.69, 0.14), (h + 2.98, 0.114), (h + 3.01, 0.148), (h + 3.08, 0.148)],
                CLAY,
                10,
            )
            rings(cx, cz, [(h + 3.079, 0.107), (h + 3.085, 0.107)], "322622", 10)
        for side in (-1, 1):
            for j in range(9):
                zz = (j - 4) * d / 8
                beam(
                    (side * (w * 0.5 - 0.04), h - 0.29, zz),
                    (side * (w * 0.5 + 0.36), h + 0.045, zz),
                    0.117,
                    WOOD,
                )
    box(-w * 0.26, h + 1.14, -d * 0.21, 0.55, 3.04, 0.62, DARKSTONE)
    for dy in (2.5, 2.67):
        box(-w * 0.26, h + dy, -d * 0.21, 0.72, 0.13, 0.77, STONE)
    for dy in (0.16, 0.33, 0.47):
        box(0, dy / 2, d / 2 + (0.49 - dy * 0.55), 1.53, dy, 0.40, STONE)
    sign(w * 0.47, 2.05, d / 2 + 0.13, typ)


def turret(x, z, r, h, spire_h, windows=True):
    n = 10
    phi = pi / n
    rings(
        x,
        z,
        [
            (0, r * 1.12),
            (0.49, r * 1.12),
            (0.67, r),
            (h * 0.61, r * 0.94),
            (h * 0.64, r * 1.02),
            (h * 0.67, r * 1.01),
            (h * 0.70, r * 0.94),
            (h - 0.74, r * 0.98),
            (h - 0.43, r * 1.13),
            (h, r * 1.13),
        ],
        STONE,
        n,
        phi,
    )
    for y, rad in [
        (h * 0.19, r),
        (h * 0.62, r * 1.03),
        (h - 0.48, r * 1.115),
        (h - 0.09, r * 1.15),
    ]:
        rings(
            x,
            z,
            [(y - 0.055, rad), (y, rad * 1.035), (y + 0.10, rad * 1.035)],
            TRIM if y == h - 0.09 else STONE,
            n,
            phi,
        )
    # Stepped corbels carry the weight of the overhanging parapet.
    if not LO:
        for i in range(n):
            angle = 2 * pi * i / n
            nx, nz = cos(angle), sin(angle)

            def point(rad, y, u, nx=nx, nz=nz):
                return (x + rad * nx - u * nz, y, z + rad * nz + u * nx)

            profile = [
                (r * 0.87, h - 0.45),
                (r * 1.13, h - 0.45),
                (r * 1.13, h - 0.62),
                (r * 1.055, h - 0.66),
                (r * 1.02, h - 0.82),
                (r * 0.93, h - 1.02),
                (r * 0.87, h - 1.02),
            ]
            extrude(
                [point(rad, y, -0.115) for rad, y in profile], (-0.23 * nz, 0, 0.23 * nx), STONE
            )
            if i % 2 and h > 7:
                # Recessed arrow loop with a splayed lower sill.
                y = h * 0.46
                beam(point(0.932 * r, y - 0.37, 0), point(0.932 * r, y + 0.37, 0), 0.094, "2d2926")
                beam(point(0.96 * r, y - 0.39, -0.16), point(0.96 * r, y - 0.39, 0.16), 0.11, STONE)
    if windows:
        for ang in range(0, 10, 2):
            a = 2 * pi * (ang + 1) / 10
            nx, nz = cos(a), sin(a)
            frame(
                x + nx * r * 0.951,
                h * 0.73,
                z + nz * r * 0.951,
                (nx, nz),
                r * 0.42,
                min(r * 1.30, h * 0.22),
                castle=True,
            )
    levels = [
        (h - 0.03, r * 1.36),
        (h + 0.20, r * 1.33),
        (h + spire_h * 0.16, r * 0.93),
        (h + spire_h * 0.44, r * 0.57),
        (h + spire_h * 0.74, r * 0.25),
        (h + spire_h, 0.055),
    ]
    rings(x, z, levels, SLATE, n, phi)
    for i in range(len(levels) - 1):
        a, ra = levels[i]
        b, rb = levels[i + 1]
        for j in range(0 if LO else 4):
            t = j / 4
            y = a + (b - a) * t
            rad = ra + (rb - ra) * t
            rings(
                x,
                z,
                [(y, rad + 0.04), (y + 0.07, rad + 0.04), (y + 0.12, rad - 0.01)],
                SLATE,
                n,
                phi,
            )
    for k in range(0 if LO else n):
        a = 2 * pi * k / n + phi
        for (ya, ra), (yb, rb) in itertools.pairwise(levels):
            beam(
                (x + cos(a) * ra, ya, z + sin(a) * ra),
                (x + cos(a) * rb, yb, z + sin(a) * rb),
                0.055,
                GOLD,
                5,
            )
    rings(
        x,
        z,
        [
            (h + spire_h - 0.04, 0.12),
            (h + spire_h + 0.16, 0.17),
            (h + spire_h + 0.29, 0.065),
            (h + spire_h + 0.75, 0.014),
        ],
        GOLD,
        8,
    )
    if spire_h > 3:
        beam((x, h + spire_h + 0.45, z), (x, h + spire_h + 1.15, z), 0.035, GOLD, 6)
        extrude(
            [
                (x, h + spire_h + 1.15, z),
                (x + 0.78, h + spire_h + 1.03, z + 0.06),
                (x + 0.98, h + spire_h + 1.11, z + 0.18),
                (x + 0.46, h + spire_h + 0.82, z + 0.14),
                (x, h + spire_h + 0.87, z),
            ],
            (0, 0, 0.016),
            "a74459",
        )


def keep():
    w, d, h = 13.4, 8.4, 7.9
    box(0, h / 2, 0, w, h, d, "d4c2ae")
    for y, ww, hh in [(0.38, 0.4, 0.76), (2.9, 0.19, 0.19), (5.05, 0.26, 0.28), (7.48, 0.37, 0.23)]:
        box(0, y, 0, w + ww, hh, d + ww, STONE)
    for s in (-1, 1):
        z = s * d / 2
        for x in (-5.1, -3.5, -1.8, 0, 1.8, 3.5, 5.1):
            frame(x, 5.39, z, (0, s), 0.81, 1.76, castle=True)
            if abs(x) > 1.9:
                frame(x, 1.04, z, (0, s), 0.76, 1.52, castle=True)
        frame(0, 0.15, z, (0, s), 2.25, 3.9, door=True, castle=True)
        for x in (-4.4, -2.55, 2.55, 4.4):
            box(x, 3.53, z + s * 0.16, 0.35, 7.06, 0.51, STONE)
    roof(0, 0, w + 0.74, d + 0.82, h, 3.7, SLATE, 0)
    for x in (-w * 0.49, w * 0.49):
        for z in (-d * 0.48, d * 0.48):
            turret(x, z, 1.31, 8.9, 4.85)
    turret(0, -1.5, 1.87, 12.9, 5.4)
    for x in (-3.45, 3.45):
        turret(x, -2.95, 1.02, 11.25, 4.45)


def clocktower():
    box(0, 3.3, 0, 3.1, 6.6, 3.1, STONE)
    box(0, 0.23, 0, 3.45, 0.46, 3.45, DARKSTONE)
    for y, sz in [(2.37, 3.3), (5.85, 3.34), (6.53, 3.55), (9.25, 3.78)]:
        box(0, y, 0, sz, 0.21, sz, TRIM)
    box(0, 7.85, 0, 3.42, 2.72, 3.42, IVORY)
    for nx, nz in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        frame(nx * 1.55, 3.01, nz * 1.55, (nx, nz), 0.77, 1.55, castle=True)

        def face(u, v, dep, nx=nx, nz=nz):
            return (nx * dep + nz * u, 7.91 + v, nz * dep - nx * u)

        beam(face(0, 0, 1.7), face(0, 0, 1.83), 1.92, WOOD, 32)
        beam(face(0, 0, 1.831), face(0, 0, 1.86), 1.70, "ffd18b", 32)
        for i in range(0, 12, 3 if LO else 1):
            a = i * 2 * pi / 12
            beam(
                face(0.70 * sin(a), 0.70 * cos(a), 1.88),
                face(0.79 * sin(a), 0.79 * cos(a), 1.88),
                0.051,
                WOOD,
            )
        for dx, dy in [(0.47, 0.32), (-0.17, 0.61)]:
            beam(face(0, 0, 1.90), face(dx, dy, 1.90), 0.069, "553c35")
    for x in (-1.62, 1.62):
        for z in (-1.62, 1.62):
            box(x, 7.84, z, 0.19, 2.74, 0.19, WOOD)
            rings(x, z, [(9.30, 0.18), (9.49, 0.18), (10.30, 0.025)], GOLD, 6)
    rings(
        0,
        0,
        [(9.40, 2.73), (9.66, 2.65), (10.25, 1.78), (11.21, 1.17), (12.48, 0.81), (13.73, 0.11)],
        SLATE,
        4,
        pi / 4,
    )
    rings(0, 0, [(13.63, 0.13), (13.93, 0.15), (14.66, 0.023)], GOLD, 8)


def greenhouse():
    a, b, base, h = 3.5, 2.5, 2.05, 2.74
    n = 8 if LO else 16
    for k in range(n):
        t, tt = 2 * pi * k / n, 2 * pi * (k + 1) / n

        def pt(lon, lat, scale=1):
            return (
                a * cos(lon) * cos(lat) * scale,
                base + h * sin(lat),
                b * sin(lon) * cos(lat) * scale,
            )

        p = pt(t, 0)
        q = pt(tt, 0)
        pp = (p[0], 0.13, p[2])
        qq = (q[0], 0.13, q[2])
        shape([pp, qq, q, p], [(0, 1, 2, 3)], "87b6a3", 2)
        beam(pp, p, 0.113, "517961")
        beam(pp, qq, 0.30, STONE)
        beam(p, q, 0.16, GOLD)
        beam((pp[0], 0.54, pp[2]), (qq[0], 0.54, qq[2]), 0.12, "658270")
        for j in range(5):
            lat = j * pi / 10
            lat2 = (j + 1) * pi / 10
            pts = [pt(t, lat), pt(tt, lat), pt(tt, lat2), pt(t, lat2)]
            if j == 4:
                pts = pts[:3]
            shape(pts, [tuple(range(len(pts)))], "b6cdc0", 2)
            beam(pt(t, lat), pt(t, lat2), 0.077, "597964", 6)
            beam(pt(t, lat), pt(tt, lat), 0.067, "688a70", 6)
    rings(
        0,
        0,
        [
            (base + h - 0.05, 0.23),
            (base + h + 0.16, 0.28),
            (base + h + 0.50, 0.07),
            (base + h + 0.76, 0.016),
        ],
        GOLD,
        8,
    )
    for side in (-1, 1):
        box(side * 1.58, 0.64, 0, 0.61, 0.14, 2.56, WOOD)
        for i in range(1 if LO else 5):
            x = side * (1.4 + random.random() * 0.33)
            z = -1 + i * 0.49
            rings(x, z, [(0.72, 0.14), (1.0, 0.19)], CLAY, 8)
            for j in range(5):
                ang = j * 2 * pi / 5
                xx = x + cos(ang) * 0.19
                zz = z + sin(ang) * 0.19
                beam((x, 0.98, z), (xx, 1.31, zz), 0.028, GREEN, 5)
                rings(xx, zz, [(1.16, 0.02), (1.38, 0.13), (1.66, 0.013)], GREEN, 5)
    frame(0, 0.03, b, (0, 1), 1.28, 2.21, castle=True)


def windmill():
    rings(
        0,
        0,
        [(0, 2.10), (0.31, 2.17), (0.51, 2.05), (3.25, 1.81), (6.59, 1.46), (6.92, 1.54)],
        IVORY,
        12,
        pi / 12,
    )
    for h, r in [(0.48, 2.06), (3.33, 1.83), (6.34, 1.63), (6.80, 1.62)]:
        rings(0, 0, [(h - 0.10, r), (h, r + 0.07), (h + 0.12, r)], WOOD, 12, pi / 12)
    rings(0, 0, [(6.93, 1.90), (7.18, 1.83), (7.69, 1.55), (8.42, 0.81), (8.64, 0.04)], CLAY, 12)
    for i in range(0, 12, 2 if LO else 1):
        ang = i * 2 * pi / 12 + pi / 12
        beam(
            (2.04 * cos(ang), 0.49, 2.04 * sin(ang)),
            (1.48 * cos(ang), 6.8, 1.48 * sin(ang)),
            0.12,
            WOOD,
        )
    frame(0, 0.12, 1.99, (0, 1), 1.01, 2.12, door=True)
    for nx, nz in [(1, 0), (-1, 0), (0, -1)]:
        frame(nx * 1.68, 4.35, nz * 1.68, (nx, nz), 0.73, 1.01)
    beam((0, 6.60, 1.36), (0, 6.60, 2.20), 0.47, WOOD, 12)


def wall():
    box(0, 1.80, 0, 5, 3.60, 0.94, STONE)
    for yy in (0.19, 2.90, 3.55):
        box(0, yy, 0, 5, 0.22, 1.12, DARKSTONE if yy < 1 else STONE)
    for i in range(5):
        xx = i - 2
        box(xx, 3.85, 0, 0.63, 0.65, 1.0, STONE)
        box(xx, 4.17, 0, 0.69, 0.11, 1.08, STONE)
    if not LO:
        for side in (-1, 1):
            for j in range(5):
                for i in range(5):
                    x = -1.99 + i + (0.25 if j % 2 else -0.15)
                    box(
                        x,
                        0.50 + j * 0.47,
                        side * 0.466,
                        0.69 + random.random() * 0.18,
                        0.34,
                        0.065,
                        STONE,
                    )


def gatehouse():
    # Real pointed arch void through the entire gate body.
    gap = 1.77
    spring = 2.50

    def top(x):
        return spring + sqrt(max(0, gap**2 - x**2)) + 0.36 * (1 - abs(x) / gap)

    for side in (-1, 1):
        box(side * 2.66, 2.58, 0, 1.78, 5.16, 1.72, STONE)
        turret(side * 2.85, 0, 0.90, 5.38, 2.55)
    for i in range(16):
        a = -gap + 2 * gap * i / 16
        b = -gap + 2 * gap * (i + 1) / 16
        extrude(
            [(a, top(a), -0.87), (b, top(b), -0.87), (b, 5.19, -0.87), (a, 5.19, -0.87)],
            (0, 0, 1.74),
            STONE,
        )
        if not LO:
            for side in (-1, 1):
                left, right = a + 0.005, b - 0.005

                def arch(u, rise, side=side):
                    return (
                        u * (1 + rise / gap),
                        top(u) + rise * (top(u) - spring) / gap,
                        side * 0.95,
                    )

                lift = 0.39 if i in (7, 8) else 0.30
                extrude(
                    [arch(left, 0.01), arch(right, 0.01), arch(right, lift), arch(left, lift)],
                    (0, 0, side * 0.14),
                    STONE,
                )
        for z in (-0.91, 0.91):
            beam((a, top(a) + 0.04, z), (b, top(b) + 0.04, z), 0.22, TRIM)
    for i in range(-3, 4):
        box(i * 0.79, 5.39, 0, 0.49, 0.51, 1.87, STONE)
    for x in (-1.89, 1.89):
        box(x, 1.20, 0.89, 0.22, 2.4, 0.22, TRIM)


def stall():
    for x in (-1.56, 1.56):
        for z in (-1.02, 1.02):
            beam((x, 0, z), (x, 2.43, z), 0.10, WOOD)
            beam((x, 1.92, z), (x * 0.78, 2.36, z), 0.083, WOOD)
    box(0, 0.53, 0, 3.20, 0.96, 1.92, WOOD)
    for i in range(12):
        x = (i - 5.5) * 0.26
        box(x, 0.53, 1.0, 0.24, 0.83, 0.05, TRIM)
    box(0, 1.03, 0, 3.45, 0.15, 2.29, TRIM)
    for i in range(9):
        a = -1.79 + i * 3.58 / 9
        b = a + 3.58 / 9 + 0.009
        col = "bb4d55" if i % 2 == 0 else "f2d5a5"
        for side in (-1, 1):
            extrude(
                [(a, 3.36, 0), (b, 3.36, 0), (b, 2.44, side * 1.37), (a, 2.44, side * 1.37)],
                (0, -0.035, 0),
                col,
            )
            extrude(
                [
                    (a, 2.46, side * 1.37),
                    (b, 2.46, side * 1.37),
                    (b - 0.03, 2.24, side * 1.37),
                    ((a + b) * 0.5, 2.17, side * 1.37),
                    (a + 0.03, 2.24, side * 1.37),
                ],
                (0, 0, 0.026),
                col,
            )
    for i in range(4):
        x = -1.20 + i * 0.79
        box(x, 1.17, 0.43, 0.71, 0.16, 0.75, TRIM)
        for j in range(2 if LO else 8):
            xx = x + random.uniform(-0.24, 0.24)
            zz = 0.44 + random.uniform(-0.25, 0.25)
            rings(
                xx,
                zz,
                [(1.23, 0.05), (1.30, 0.105), (1.39, 0.064)],
                ["ce8056", "b74e54", "80934a", "dda55a"][i],
                7,
            )


def create_model(asset, low_detail=False):
    global LO
    LO = low_detail
    name = asset + ("_lod" if LO else "")
    builder = models[asset]
    V.clear()
    F.clear()
    COLORS.clear()
    M.clear()
    random.seed(sum(name.encode()))
    builder()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(V, [], F)
    for mat in mats:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set("material_index", M)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    palette = bm.verts.layers.float_color.get("Color")
    if palette is None:
        palette = bm.verts.layers.float_color.new("Color")
    bm.verts.ensure_lookup_table()
    for vertex in bm.verts:
        vertex[palette] = COLORS[vertex.index]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    colors_by_vertex = [tuple(vertex[palette]) for vertex in bm.verts]
    bm.to_mesh(mesh)
    bm.free()
    colors = mesh.color_attributes.get("Color")
    if colors is None:
        colors = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    colors.data.foreach_set("color", [value for color in colors_by_vertex for value in color])
    mesh.color_attributes.active_color = colors
    uv = mesh.uv_layers.new(name="Craft UV")
    for face in mesh.polygons:
        nx, ny, nz = map(abs, face.normal)
        for loop_id in face.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[loop_id].vertex_index].co
            if mats[face.material_index].name.startswith("Slate"):
                # Slate courses run along the roof ridge; rake follows its pitch.
                if nz > 0.20 and nx > ny:
                    u, v = y * 0.48, (z - 0.2 * abs(x)) * 0.53
                elif nz > 0.20 and ny >= nx:
                    u, v = x * 0.48, (z - 0.2 * abs(y)) * 0.53
                else:
                    u, v = (x if ny > nx else y) * 0.48, z * 0.53
            elif nz > max(nx, ny):
                u, v = x * 0.48, y * 0.48
            else:
                u, v = (x if ny >= nx else y) * 0.48, z * 0.48
            uv.data[loop_id].uv = (u, v)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    return obj


def export(asset, low_detail=False):
    obj = create_model(asset, low_detail)
    mesh = obj.data
    name = asset + ("_lod" if low_detail else "")
    # Preserve material names for surface batching and metre-space coordinates
    # for the keep cutaway. Meshopt compression requires no runtime fetch.
    packer = OUT.parents[1] / "node_modules" / ".bin" / "gltfpack"
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / (name + ".glb")
        bpy.ops.export_scene.gltf(
            filepath=str(source),
            export_format="GLB",
            use_selection=True,
            export_texcoords=True,
            export_yup=True,
            export_extras=False,
        )
        subprocess.run(
            [
                str(packer),
                "-i",
                str(source),
                "-o",
                str(OUT / source.name),
                "-c",
                "-km",
                "-kv",
                "-noq",
            ],
            check=True,
        )
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)


models = {
    "cottage1": lambda: cottage(0),
    "cottage2": lambda: cottage(1),
    "cottage3": lambda: cottage(2),
    "mill": lambda: cottage(0, 7, 6),
    "clocktower": clocktower,
    "windmill": windmill,
    "keep": keep,
    "spire": lambda: turret(0, 0, 2.1, 10.5, 6.6),
    "wall": wall,
    "gatehouse": gatehouse,
    "stall": stall,
    "greenhouse": greenhouse,
}
if __name__ == "__main__":
    import sys

    selected = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else models
    for nm in selected or models:
        for low in (False, True):
            export(nm, low)
