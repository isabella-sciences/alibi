"""Bake local-space Menagerie surfaces, machined fixtures and low-poly branch cages."""

import gzip
import json
import sys
from pathlib import Path

import fast_simplification as fs
import mujoco as mj
import numpy as np
import trimesh as tm
from scipy.spatial.transform import Rotation


def pack(src, key):
    path = Path("alibi_robotics/models") / key
    dynamics = mj.MjModel.from_xml_path(str(path / "model.xml"))
    visual = mj.MjModel.from_xml_path(str(src / (key + ".xml")))
    items = []
    cages = []

    def add(v, n, f, body, col):
        items.append((v, n, f, body, col))

    def solid(geo, b, c):
        m = geo.copy()
        m.unmerge_vertices()
        add(m.vertices, np.repeat(m.face_normals, 3, axis=0), m.faces, b, c)

    def box(x, y, z, a, b, c, tint=0x29313D, body=0, chamfer=0.001):
        d = min(a / 4, b / 4, c / 4, chamfer)
        pts = []
        for w, h in [(d, -c / 2), (0, -c / 2 + d), (0, c / 2 - d), (d, c / 2)]:
            u = a / 2 - w
            v = b / 2 - w
            k = 0.8 * d
            pts.extend(
                [
                    [x + i, y + j, z + h]
                    for i, j in [
                        (-u + k, -v),
                        (u - k, -v),
                        (u, -v + k),
                        (u, v - k),
                        (u - k, v),
                        (-u + k, v),
                        (-u, v - k),
                        (-u, -v + k),
                    ]
                ]
            )
        m = tm.convex.convex_hull(np.array(pts))
        solid(m, body, tint)
        return m

    def cylinder(x, y, z, r, h, tint=0x30353B, n=24, body=0):
        m = tm.creation.cylinder(radius=r, height=h, sections=n)
        m.apply_translation([x, y, z])
        solid(m, body, tint)

    def bolt(x, y, z, s):
        for _i, (r, h, col, n) in enumerate(
            [
                (1.26, 0.1, 0x080E12, 20),
                (1, 0.27, 0x707B85, 20),
                (0.8, 0.29, 0x303941, 20),
                (0.47, 0.305, 0x080C12, 6),
            ]
        ):
            cylinder(x, y, z + h * s / 2, r * s, h * s, col, n)

    for i in range(visual.ngeom):
        g = visual.geom(i)
        if g.group[0] != 2:
            continue
        j = g.dataid[0]
        b = int(g.bodyid[0])
        assert visual.body(b).name == dynamics.body(b).name
        name = visual.material(g.matid[0]).name
        col = {
            "white": 0xF7F8F9,
            "off_white": 0xE8EDEF,
            "black": 0x242932,
            "light_blue": 0x11A2DA,
            "green": 0x00CF82,
            "gray": 0xA4ABB6,
            "metal": 0xE0E7EC,
        }.get(name, 0xC1C7CC)
        va = visual.mesh_vertadr[j]
        fa = visual.mesh_faceadr[j]
        v = visual.mesh_vert[va : va + visual.mesh_vertnum[j]].astype(float)
        v = Rotation.from_quat(np.roll(g.quat, -1)).apply(v) + g.pos
        f = visual.mesh_face[fa : fa + visual.mesh_facenum[j]].copy()
        m = tm.Trimesh(v, f, process=True)

        def lod(m, number):
            if len(m.faces) < number:
                return m
            v, f = fs.simplify(
                np.asarray(m.vertices),
                np.asarray(m.faces, dtype=np.int32),
                target_count=int(number),
            )
            return tm.Trimesh(v, f, process=False)

        slim = lod(m, max(160, len(m.faces) * (0.38 if key == "panda" else 0.13)))
        add(slim.vertices, slim.vertex_normals, slim.faces, b, col)
        if (b != 1 or key == "go2") and len(m.faces) > 300 and m.area > 0.004:
            cage = lod(m, max(22, min(145, m.area * 760)))
            if len(cage.faces) > 164:
                cage = lod(m.convex_hull, 48)
            cages.append((cage, b))
    if key == "panda":
        # The collision prism runs from 73 mm to 195 mm in the hand frame.
        tool = box(0, 0, 0.134, 0.028, 0.028, 0.122, 0xFF5B12, 9, 0.0018)
        cages.append((tool, 9))
        for k in range(3):
            box(0, 0, 0.122 + 0.004 * k, 0.0289, 0.0289, 0.0018, 0xB23308, 9)
        box(0, 0, 0.165, 0.02895, 0.02895, 0.002, 0xFFB258, 9)
        box(0, 0, 0.187, 0.0289, 0.0289, 0.0035, 0xE24509, 9)
        for z, h, r, c in [
            (-0.022, 0.04, 0.15, 0x1C2731),
            (-0.002, 0.006, 0.136, 0x86909A),
            (0.001, 0.003, 0.124, 0x344454),
        ]:
            cylinder(0, 0, z, r, h, c, 64)
        for i in range(12):
            a = i * np.pi / 6
            bolt(0.111 * np.cos(a), 0.111 * np.sin(a), 0.003, 0.0055)
        box(0.48, 0, 0.022, 0.402, 0.752, 0.121, 0x263443, 0, 0.008)
        box(0.48, 0, 0.08, 0.366, 0.714, 0.009, 0x9BA7B0)
        for s in [-1, 1]:
            y = 0.16 * s
            box(0.48, y, 0.133, 0.316, 0.278, 0.114, 0x515C68, 0, 0.004)
            box(0.48, y, 0.182, 0.319, 0.279, 0.016, 0x242C36)
            box(0.48, y, 0.193, 0.318, 0.278, 0.010, 0x919FAA, 0, 0.0012)
            box(0.48, 0.043 * s, 0.197, 0.314, 0.044, 0.0031, 0xC3D1D9)
            box(0.48, s * 0.068, 0.198, 0.312, 0.0018, 0.0003, 0x27313B)
            for x in [0.361, 0.599]:
                for yy in [0.098, 0.265]:
                    bolt(x, s * yy, 0.198, 0.011)
                bolt(x, 0.332 * s, 0.085, 0.009)
            for j in range(37):
                box(
                    0.338 + j * 0.008,
                    0.077 * s,
                    0.1987,
                    0.0008,
                    0.008 if j % 5 == 0 else 0.004,
                    0.0002,
                    0x2A3339,
                )
            for j in range(9):
                box(
                    0.478 + (j - 4) * 0.014,
                    0.27 * s,
                    0.1987,
                    0.009,
                    0.016,
                    0.00023,
                    0xE39929 if j % 2 else 0x263340,
                )
            for a in [-1, 1]:
                box(0.48 + a * 0.158, y, 0.132, 0.002, 0.21, 0.026, 0x272F38)
                for j in range(9):
                    box(0.48 + a * 0.16, y + (j - 4) * 0.019, 0.132, 0.001, 0.01, 0.013, 0x7A8A94)
        for y in [-0.395, 0.395]:
            box(0.28, y, -0.024, 1.25, 0.025, 0.035, 0x455161)
    tree = []
    for b in range(dynamics.nbody):
        body = dynamics.body(b)
        jid = int(body.jntadr[0])
        tree.append(
            [
                int(body.parentid[0]),
                body.pos.tolist(),
                body.quat.tolist(),
                int(dynamics.jnt_type[jid]) if jid >= 0 else -1,
                int(dynamics.jnt_qposadr[jid]) if jid >= 0 else 0,
                dynamics.jnt_axis[jid].tolist() if jid >= 0 else [0, 0, 0],
            ]
        )
    # Interleaved float position, normal, color, body index. Repeated topology compresses well.
    verts = []
    faces = []
    lines = []
    lows = []
    offset = 0
    for v, n, f, b, c in items:
        paint = np.array([c >> 16, (c >> 8) & 255, c & 255]) / 255
        verts.append(np.c_[v, n, np.tile(np.r_[paint, b], (len(v), 1))])
        faces.append(f + offset)
        offset += len(v)
    for m, b in cages:
        lows.append(
            np.c_[m.vertices, m.vertex_normals, np.tile([1, 1, 1, b], (len(m.vertices), 1))]
        )
        lines.append(m.edges_unique + offset)
        offset += len(m.vertices)
    v = np.round(np.vstack(verts + lows), 6).astype("<f4")
    f = np.vstack(faces).astype("<u4").ravel()
    edges = np.vstack(lines).astype("<u4").ravel()
    info = dict(
        tree=tree,
        vertices=len(v),
        indices=len(f),
        ghost=len(edges),
        surface=sum(len(x) for x in verts),
    )
    blob = json.dumps(info, separators=(",", ":")).encode()
    raw = blob + b" " * (-len(blob) % 4) + v.tobytes() + f.tobytes() + edges.tobytes()
    dest = path / "display.bin.gz"
    dest.write_bytes(gzip.compress(np.uint32((len(blob) + 3) // 4 * 4).tobytes() + raw, 6, mtime=0))
    print(key, info["vertices"], len(f) // 3, len(edges) // 2, dest.stat().st_size)


if __name__ == "__main__":
    for sub, key in [("franka_emika_panda", "panda"), ("unitree_go2", "go2")]:
        pack(Path(sys.argv[1]) / sub, key)
