"""Apply Sailor's sea-glass hair palette to her existing rigged GLB.

Usage: python tools/art/recolor-sailor-hair.py source.glb public/assets/islanders/sailor.glb

This is a material rebake, not a remesh: both LODs, their UVs, skinning and
all non-image buffer views are preserved byte-for-byte. Requires Pillow and
NumPy, like the other offline art tools. The UV mask uses the model's head
coordinates and existing hair pigments so it cannot tint the purple outfit.
"""
from __future__ import annotations

import io
import json
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter


FINISH = "sea-glass-teal-v1"


def accessor(document: dict, binary: bytes, index: int) -> np.ndarray:
    spec = document["accessors"][index]
    view = document["bufferViews"][spec["bufferView"]]
    components = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[spec["type"]]
    dtype = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[spec["componentType"]]
    return np.frombuffer(
        binary, dtype=dtype, count=spec["count"] * components,
        offset=view.get("byteOffset", 0) + spec.get("byteOffset", 0),
    ).reshape(-1, components)


def head_surface(document: dict, binary: bytes, width: int, height: int) -> np.ndarray:
    """Bake a model-space hair envelope into the existing atlas for both LODs."""
    mask = np.zeros((height, width), dtype=bool)
    protected = np.zeros((height, width), dtype=bool)
    for mesh in document["meshes"]:
        for primitive in mesh["primitives"]:
            points = accessor(document, binary, primitive["attributes"]["POSITION"])
            uv = accessor(document, binary, primitive["attributes"]["TEXCOORD_0"])
            triangles = accessor(document, binary, primitive["indices"]).reshape(-1, 3)
            for triangle in triangles:
                pos = points[triangle]
                mapped = uv[triangle] * np.array([width, height])
                lo = np.maximum(0, np.floor(mapped.min(axis=0)).astype(int))
                hi = np.minimum([width, height], np.ceil(mapped.max(axis=0)).astype(int) + 1)
                if np.any(lo >= hi):
                    continue
                a, b, c = mapped
                determinant = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
                if abs(determinant) < 1e-8:
                    continue
                y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]
                u = ((b[1] - c[1]) * (x + .5 - c[0]) + (c[0] - b[0]) * (y + .5 - c[1])) / determinant
                v = ((c[1] - a[1]) * (x + .5 - c[0]) + (a[0] - c[0]) * (y + .5 - c[1])) / determinant
                w = 1 - u - v
                surface = u[..., None] * pos[0] + v[..., None] * pos[1] + w[..., None] * pos[2]
                sx, sy, sz = surface[..., 0], surface[..., 1], surface[..., 2]
                # Hair falls over both shoulders and covers the rear of the neck.
                # Keep the central face, necklace and shirt out of the envelope.
                envelope = (sy > .93) | (
                    (sy > .745) & ((np.abs(sx) > .036) | (sz < -.012))
                )
                face = ((sx / .057) ** 2 + ((sy - .902) / .062) ** 2 < 1) & (sz > .025)
                ears = (((np.abs(sx) - .058) / .020) ** 2 + ((sy - .889) / .030) ** 2 < 1) & (sz > .012)
                neck = (np.abs(sx) < .036) & (sy < .866) & (sz > .012)
                shoulders = (np.abs(sx) > .080) & (sy < .816)
                envelope &= ~(face | ears | neck | shoulders)
                inside = (u >= 0) & (v >= 0) & (w >= 0)
                mask[lo[1]:hi[1], lo[0]:hi[0]] |= inside & envelope
                protected[lo[1]:hi[1], lo[0]:hi[0]] |= inside & ~envelope
    # Include the original UV gutter. Pigment selection below prevents bleed
    # into skin or clothing on an adjacent island.
    gutter = np.array(Image.fromarray(mask.astype("uint8") * 255).filter(ImageFilter.MaxFilter(3))) > 0
    return gutter & ~protected


def recolor(source: Path, destination: Path) -> None:
    data = source.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data)
    assert magic == b"glTF" and version == 2 and length == len(data), "Expected a complete glTF 2 GLB"
    json_size, json_type = struct.unpack_from("<I4s", data, 12)
    assert json_type == b"JSON"
    document = json.loads(data[20:20 + json_size])
    if document.get("asset", {}).get("extras", {}).get("hairFinish") == FINISH:
        destination.write_bytes(data)
        print(f"{destination}: already has {FINISH}; unchanged")
        return
    binary_size, binary_type = struct.unpack_from("<I4s", data, 20 + json_size)
    assert binary_type == b"BIN\0"
    binary = data[28 + json_size:28 + json_size + binary_size]
    image_view_id = document["images"][0]["bufferView"]
    image_view = document["bufferViews"][image_view_id]
    offset, size = image_view.get("byteOffset", 0), image_view["byteLength"]
    original = Image.open(io.BytesIO(binary[offset:offset + size])).convert("RGB")
    hsv = np.asarray(original.convert("HSV")).astype(float) / 255
    hue, saturation, value = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    head = head_surface(document, binary, original.width, original.height)
    # Golden strands and the existing violet highlights are the only pigments
    # repainted. Peach skin, dark lashes, jewellery and the outfit are excluded.
    golden = (hue < .18) & (saturation > .16) & (saturation < .80) & (value > .25) & (value < .87)
    violet = (hue > .65) & (saturation > .16) & (value > .25) & (value < .84)
    mask = head & (golden | violet)
    assert 10000 < np.count_nonzero(mask) < original.width * original.height * .15, "Unexpected hair coverage"

    # Preserve the painted strand luminance; cool the former violet streaks to
    # deeper blue-green. The brighter tips remain sea-glass rather than neon.
    shade = np.clip((value - .11) / .64, 0, 1)
    shadow = np.array([.035, .20, .22])
    highlight = np.array([.30, .80, .76])
    teal = shadow + shade[..., None] * (highlight - shadow)
    teal[violet] *= np.array([.68, .82, 1.04])
    painted = np.asarray(original).copy()
    painted[mask] = np.rint(np.clip(teal[mask], 0, 1) * 255).astype("uint8")
    assert np.array_equal(painted[~mask], np.asarray(original)[~mask])
    image_bytes = io.BytesIO()
    # Lossless encoding keeps every decoded non-hair texel exactly unchanged.
    Image.fromarray(painted).save(image_bytes, "WEBP", lossless=True, method=6)
    replacement = image_bytes.getvalue()

    rebuilt = bytearray()
    for index, view in enumerate(document["bufferViews"]):
        old_offset, old_size = view.get("byteOffset", 0), view["byteLength"]
        contents = replacement if index == image_view_id else binary[old_offset:old_offset + old_size]
        rebuilt.extend(b"\0" * (-len(rebuilt) % 4))
        view["byteOffset"] = len(rebuilt)
        view["byteLength"] = len(contents)
        rebuilt.extend(contents)
        if index != image_view_id:
            assert rebuilt[view["byteOffset"]:view["byteOffset"] + old_size] == binary[old_offset:old_offset + old_size]
    document["buffers"][0]["byteLength"] = len(rebuilt)
    rebuilt.extend(b"\0" * (-len(rebuilt) % 4))
    for material in document["materials"]:
        material["name"] = material.get("name", "").replace("sailer", "sailor")
    document["asset"].setdefault("extras", {}).update({
        "character": "Sailor", "hairFinish": FINISH,
        "hairPalette": ["#093338", "#4DCCC2"],
    })
    encoded = json.dumps(document, separators=(",", ":"), ensure_ascii=False).encode()
    encoded += b" " * (-len(encoded) % 4)
    result = struct.pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(rebuilt))
    result += struct.pack("<I4s", len(encoded), b"JSON") + encoded
    result += struct.pack("<I4s", len(rebuilt), b"BIN\0") + rebuilt
    destination.write_bytes(result)
    print(f"{destination}: recolored {np.count_nonzero(mask):,} hair texels; geometry, rig and non-hair texels preserved")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    recolor(Path(sys.argv[1]), Path(sys.argv[2]))
