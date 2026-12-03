"""Bake the Mt. Gigga rock shelter in the measured gameplay envelope (metres, Y up)."""
from pathlib import Path
import json
import math
import numpy as np
import trimesh


root = Path(__file__).resolve().parents[2]
target = root / "public/assets/library/custom/mt-gigga/cave-arch.glb"
vertices, colors = [], []


def pigment(rgb, gain=1):
    # glTF multiplies vertex colours in linear space.
    c = np.clip(np.asarray(rgb) * gain / 255, 0, 1)
    return [*np.rint(255 * np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)), 255]


def triangle(a, b, c, facing, rgb, gain=1):
    if np.dot(np.cross(b - a, c - a), facing) < 0:
        b, c = c, b
    vertices.extend([a, b, c])
    colors.extend([pigment(rgb, gain)] * 3)


def strip(a, b, kind, rgb):
    for i in range(len(a) - 1):
        mid = (a[i] + a[i + 1] + b[i] + b[i + 1]) / 4
        facing = np.array([0., 0., 1.])
        if kind == "tunnel":
            facing = np.array([-mid[0], 2.4 - mid[1], .18])
        if kind == "outside":
            facing = np.array([mid[0], mid[1] - 2.4, .2])
        gain = 1 + .045 * math.sin(2.7 * i + mid[2])
        if kind == "tunnel":
            # Warm lantern bounce falls off into the recess on the far wall.
            warm = math.exp(-.18 * ((mid[0] - 3) ** 2 + (mid[1] - 4.4) ** 2 + (mid[2] - 2.8) ** 2))
            face_color = np.asarray(rgb) + warm * np.array([37, 19, 1])
        else:
            face_color = rgb
        triangle(a[i], a[i + 1], b[i], facing, face_color, gain)
        triangle(a[i + 1], b[i + 1], b[i], facing, face_color, gain * .985)


# The tunnel fits between the two structural jambs. Its asymmetric crown and
# shallow ledges continue around the shoulders and into the excavated face.
inner = np.array([[-2.90,0],[-3.00,1.01],[-2.92,2.30],[-2.98,3.63],[-2.79,4.68],
                  [-2.26,5.45],[-1.33,5.95],[-.43,6.13],[.56,6.02],[1.57,5.79],
                  [2.37,5.28],[2.78,4.50],[2.97,3.34],[2.89,2.10],[2.91,1.03],[2.88,0]])
outer = np.array([[-5.50,0],[-5.43,1.15],[-5.49,2.72],[-5.20,4.36],[-5.16,5.65],
                  [-4.45,6.91],[-2.87,7.75],[-1.31,8.01],[.42,7.88],[2.18,7.65],
                  [3.89,7.40],[4.82,6.21],[5.18,4.70],[5.31,2.90],[5.50,1.50],[5.33,0]])
phase = np.arange(len(inner))
front = 2.54 + .28 * np.sin(phase * 1.94) + .13 * np.sin(phase * .63)


def ring(xy, depth):
    return np.column_stack((xy, np.broadcast_to(depth, len(xy))))


lip = ring(inner, front)
previous = lip
for width, z, rgb in [
    (.12, .27, (133, 127, 113)), (.31, .10, (147, 139, 121)),
    (.36, -.10, (108, 106, 99)), (.65, -.22, (140, 136, 125)),
    (.76, -.43, (116, 117, 111)), (1., -.85, (133, 134, 122))
]:
    pts = ring(inner + width * (outer - inner), front + z + .09 * np.sin(phase * 1.7 + width * 5))
    strip(previous, pts, "face", rgb)
    previous = pts
back = ring(outer, -3.05)
strip(previous, back, "outside", (113, 114, 107))

previous = lip
for z, taper, rgb in [(1.67,.97,(107,107,104)),(.78,.99,(92,95,97)),(-.42,.93,(79,83,88)),
                      (-1.45,.88,(66,72,78)),(-2.46,.82,(57,64,71))]:
    xy = inner.copy()
    xy[:, 0] *= taper
    xy[:, 1] *= .82 + .18 * taper
    pts = ring(xy, z + .10 * np.sin(phase * 1.6 + z))
    strip(previous, pts, "tunnel", rgb)
    previous = pts
# Rough courses across the rear face read in the lamp spill. A triangle fan
# pointed at the centre would show a pinwheel in a head-on view.
rear_start = len(vertices)
rear = []
for j, y in enumerate([0., .68, 1.86, 2.12, 3.44, 4.17, 5.37, 6.48]):
    row = []
    for i, x in enumerate([-3.25, -2.31, -1.68, -.42, .58, 1.86, 2.66, 3.25]):
        row.append(np.array([x + .12*math.sin(i+j*2), y + .12*math.sin(i*1.4+j),
                             -2.78 + .12*math.sin(i*.9+j*2)]))
    if rear:
        for i in range(len(row)-1):
            tint = (66,71,74) if j in [2,4,6] else (56,61,65)
            triangle(rear[i], rear[i+1], row[i], [0,0,1], tint)
            triangle(rear[i+1], row[i+1], row[i], [0,0,1], tint, .97)
    rear = row
rear_end = len(vertices)

# Flakes break across the direction of the arch rather than ringing the
# opening in concentric bands. Their tapered ends merge back into the wall.
def outcrop(x, y, width, height, tilt, depth, rgb):
    outline = [(-1,-.32),(-.68,-.57),(.32,-.41),(.98,-.24),(.86,.18),
               (.38,.45),(-.41,.56),(-.92,.22)]
    rim, inset = [], []
    for u,v in outline:
        px = float(np.clip(x+u*width, -5.5, 5.5))
        py = max(.015, y + v*height + tilt*u)
        rim.append(np.array([px,py,depth-.62]))
        inset.append(np.array([x+(px-x)*.89, y+(py-y)*.78, depth+.13*v-.09*u]))
    centre = np.array([x-.14*width,y+.06*height,depth+.10])
    for i in range(len(rim)):
        j = (i+1)%len(rim)
        triangle(inset[i],inset[j],centre,[0,0,1],rgb,1+.026*math.sin(i))
        outward = (rim[i]+rim[j])/2-centre
        outward[2] = .32
        triangle(rim[i],rim[j],inset[i],outward,rgb,.85)
        triangle(inset[i],rim[j],inset[j],outward,rgb,.87)

outcrop(-4.21, .67, 1.18, 1.48, .20, 2.95, (120,121,112))
outcrop(-4.11, 2.06, 1.28, 1.86, .18, 3.10, (139,138,125))
outcrop(-3.94, 3.52, 1.03, 1.22, .23, 3.06, (149,143,125))
outcrop(-3.56, 5.55, 1.15, 1.05, .27, 2.96, (126,128,119))
outcrop(-1.49, 7.05, 1.55, 1.15, .16, 2.90, (146,143,128))
outcrop(3.99, 1.10, 1.16, 1.98, .18, 3.0, (134,133,120))
outcrop(4.17, 2.51, 1.25, 1.15, .14, 2.89, (145,141,126))
outcrop(4.0, 4.46, .78, 2.36, -.23, 2.87, (126,126,116))

# A gravel fan carries the eye from sunlight to the back. Keep the playable
# floor flush with the surrounding landing and clear of tall loose geometry.
previous = None
# The lowest stone in the rear wall sets the fitted model's ground datum.
# Seat the gravel on that datum so the leading edge cannot catch a moving hoof.
datum = min(p[1] for p in vertices)
for z, width, height, rgb in [(3.43,3.90,.0,(132,120,101)), (2.15,3.3,.020,(124,113,97)),
                             (.65,3.05,.035,(102,96,88)),(-.9,3.0,.035,(78,79,77)),(-3.02,3.2,.030,(57,61,65))]:
    row = [np.array([width * x, datum + height * (1 + .08 * (1 - abs(x))), z + .08 * math.sin(x*3)]) for x in [-1,-.55,0,.43,1]]
    if previous:
        for i in range(4):
            triangle(previous[i],previous[i+1],row[i],[0,1,0],rgb)
            triangle(previous[i+1],row[i+1],row[i],[0,1,0],rgb,.98)
    previous = row

def solid(mesh, rgb):
    for a,b,c in mesh.triangles:
        vertices.extend([a,b,c])
        colors.extend([pigment(rgb)] * 3)


def strut(a, b, radius, rgb, sides=8):
    solid(trimesh.creation.cylinder(radius=radius, segment=np.array([a,b]), sections=sides), rgb)


# Wall bracket, handle, glass and protective cage. Retain the source art's
# forward extent so the centred library fit stays aligned with collision.
iron, brass = (61,56,49), (136,102,64)
lamp_start = len(vertices)
strut((3.24,5.12,2.22),(3.06,5.12,3.82),.055,iron)
strut((3.22,4.82,2.43),(3.07,5.09,3.53),.039,iron)
strut((3.06,5.10,3.51),(3.06,4.82,3.51),.041,iron)
strut((3.06,4.21,3.51),(3.06,4.72,3.51),.162,(255,201,103))
for y in [4.18,4.72]:
    strut((3.06,y,3.51),(3.06,y+.075,3.51),.205,brass)
for dx,dz in [(1,0),(-1,0),(0,1),(0,-1)]:
    x,z = 3.06+.166*dx,3.51+.166*dz
    strut((x,4.20,z),(x,4.77,z),.014,iron,5)

points = np.asarray(vertices)
low = np.array([-5.5, 0., -3.05])
high = np.array([5.5, 8.01, 3.82])
points = low + (points - points.min(axis=0)) / np.ptp(points,axis=0) * (high-low)
scene = trimesh.Scene()
collision = {}
for name, rows in [
    ("arch", np.r_[0:rear_start, rear_end:lamp_start]),
    ("rear", np.arange(rear_start, rear_end)),
    ("lantern", np.arange(lamp_start, len(points))),
]:
    mesh = trimesh.Trimesh(vertices=points[rows], faces=np.arange(len(rows)).reshape(-1, 3), process=False)
    mesh.visual.vertex_colors = np.asarray(colors, dtype=np.uint8)[rows]
    scene.add_geometry(mesh, geom_name=name, node_name=name)
    if name != "lantern":
        # Same centred 98% library fit as the game. Weld the render vertices
        # and quantize to 1/100000 of the descriptor size for Rapier.
        fitted = .98 * (points[rows] - (low + high) / 2) / (high - low)
        unique, indices = np.unique(np.rint(fitted * 100000).astype(int), axis=0, return_inverse=True)
        collision[name] = {"positions": unique.flatten().tolist(), "triangles": indices.tolist()}
target.write_bytes(scene.export(file_type="glb", include_normals=True))
(root / "src/world/mountain-cave-collision.json").write_text(
    json.dumps({"units": 100000, **collision}, separators=(",", ":")) + "\n", encoding="utf-8")
