"""Bake the painted menu frames once so desktop display scaling cannot expose tile edges."""

from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / "public/assets/ui/sprites/menu"
OUTPUT = ROOT / "src/core/assets/menu/frames"


def bake(name, size, cut, rim, output_name=None):
    with Image.open(SOURCES / f"{name}.png") as source:
        sprite = source.convert("RGBA")
    width, height = size
    frame = Image.new("RGBA", size)
    sx = (0, cut, sprite.width - cut, sprite.width)
    sy = (0, cut, sprite.height - cut, sprite.height)
    dx = (0, rim, width - rim, width)
    dy = (0, rim, height - rim, height)
    for row in range(3):
        for col in range(3):
            dest_size = (dx[col + 1] - dx[col], dy[row + 1] - dy[row])
            source_box = (sx[col], sy[row], sx[col + 1], sy[row + 1])
            tile = sprite.resize(dest_size, Image.Resampling.LANCZOS, box=source_box)
            frame.paste(tile, (dx[col], dy[row]))
    frame.save(OUTPUT / f"{output_name or name}.webp", lossless=True, method=6)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bake("panel_tall", (1320, 795), 62, 38)
    bake("stat_card", (520, 190), 47, 22)
    bake("stat_card", (940, 78), 52, 19, "stat_field")
    for color in ("yellow", "purple"):
        for state in ("normal", "hover", "pressed"):
            bake(f"button_{color}_{state}", (480, 112), 42, 25)
