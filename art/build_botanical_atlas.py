"""Pack isolated, photo-detailed foliage sprays into the runtime tree atlas."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "art" / "foliage-leaf-atlas-source.png"
OUTPUT = ROOT / "public" / "scenery" / "botanical-cards.webp"
CLUMP_SOURCE = ROOT / "art" / "foliage-atlas-source.png"
CLUMP_OUTPUT = ROOT / "public" / "scenery" / "botanical-clumps.webp"
SIZE, CELL, INSET = 2048, 256, 8


def remove_background(image: Image.Image) -> Image.Image:
    rgba = np.asarray(image.convert("RGBA")).copy()
    # The generated source contains genuine alpha but retains a faint backdrop fringe.
    background = ndimage.binary_dilation(rgba[:, :, 3] < 128, iterations=1)
    rgba[:, :, 3][background] = 0
    return Image.fromarray(rgba)


def grade_blossoms(image: Image.Image) -> Image.Image:
    rgba = np.asarray(image).copy()
    hsv = np.asarray(Image.fromarray(rgba[:, :, :3], "RGB").convert("HSV")).copy()
    # Bottom-left quadrant contains the cherry foliage. Preserve a rosy tone in sunset light.
    y, x = image.height // 2, image.width // 2
    blossom = hsv[y:, :x].astype(np.float32)
    blossom[:, :, 1] = np.clip(blossom[:, :, 1] * 1.30, 0, 255)
    blossom[:, :, 2] = np.clip(blossom[:, :, 2] * 0.58, 0, 255)
    hsv[y:, :x] = blossom.astype(np.uint8)
    rgba[:, :, :3] = np.asarray(Image.fromarray(hsv, "HSV").convert("RGB"))
    return Image.fromarray(rgba)


def main() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    cleaned = grade_blossoms(remove_background(source))
    half = source.width // 2
    atlas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    usable = CELL - INSET * 2
    quadrants = ((0, 0), (1, 0), (0, 1), (1, 1))

    for species, (qx, qy) in enumerate(quadrants):
        left, top = qx * half, qy * half
        for index in range(16):
            x0 = left + round((index % 4) * half / 4)
            x1 = left + round(((index % 4) + 1) * half / 4)
            y0 = top + round((index // 4) * half / 4)
            y1 = top + round(((index // 4) + 1) * half / 4)
            crop = cleaned.crop((x0, y0, x1, y1)).resize((usable, usable), Image.Resampling.LANCZOS)
            tile = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            tile.alpha_composite(crop, (INSET, INSET))
            tile.putalpha(tile.getchannel("A").filter(ImageFilter.GaussianBlur(0.45)))
            col = (species % 2) * 4 + (index % 4)
            row = (species // 2) * 4 + (index // 4)
            atlas.alpha_composite(tile, (col * CELL, row * CELL))

    atlas.save(OUTPUT, "WEBP", lossless=True, method=6)
    print(f"Wrote {OUTPUT.relative_to(ROOT)} ({OUTPUT.stat().st_size:,} bytes)")

    clump_source = Image.open(CLUMP_SOURCE).convert("RGBA")
    rgba = np.asarray(clump_source).copy()
    rgb = rgba[:, :, :3].astype(np.float32) / 255
    maximum, minimum = rgb.max(axis=2), rgb.min(axis=2)
    saturation = np.divide(maximum - minimum, maximum, out=np.zeros_like(maximum), where=maximum > 0)
    likely_background = (maximum > 0.80) & (saturation < 0.105)
    labels, _ = ndimage.label(likely_background, structure=np.ones((3, 3), dtype=np.uint8))
    border = np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1]))
    background = np.isin(labels, np.unique(border)) & likely_background
    rgba[:, :, 3][ndimage.binary_dilation(background, iterations=1)] = 0
    clumps = grade_blossoms(Image.fromarray(rgba))
    half = clump_source.width // 2
    clump_atlas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    for species, (qx, qy) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
        left, top = qx * half, qy * half
        pixels = np.asarray(clumps)[top:top + half, left:left + half]
        labels, count = ndimage.label(pixels[:, :, 3] > 128, structure=np.ones((3, 3), dtype=np.uint8))
        clusters = []
        for label in range(1, count + 1):
            ys, xs = np.where(labels == label)
            if len(xs) >= 1800:
                clusters.append((len(xs), (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)))
        clusters.sort(key=lambda item: item[0], reverse=True)
        if not clusters:
            raise RuntimeError(f"No distant foliage samples found in quadrant {species}")
        for index in range(16):
            _, (x0, y0, x1, y1) = clusters[index % len(clusters)]
            padding = 10
            crop = clumps.crop((max(0, left + x0 - padding), max(0, top + y0 - padding),
                                min(clump_source.width, left + x1 + padding), min(clump_source.height, top + y1 + padding)))
            if index >= len(clusters):
                crop = crop.transpose(Image.Transpose.FLIP_LEFT_RIGHT if index % 2 else Image.Transpose.ROTATE_180)
            crop.thumbnail((usable, usable), Image.Resampling.LANCZOS)
            tile = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            tile.alpha_composite(crop, ((CELL - crop.width) // 2, (CELL - crop.height) // 2))
            tile.putalpha(tile.getchannel("A").filter(ImageFilter.GaussianBlur(0.45)))
            col, row = (species % 2) * 4 + index % 4, (species // 2) * 4 + index // 4
            clump_atlas.alpha_composite(tile, (col * CELL, row * CELL))
    clump_atlas.save(CLUMP_OUTPUT, "WEBP", lossless=True, method=6)
    print(f"Wrote {CLUMP_OUTPUT.relative_to(ROOT)} ({CLUMP_OUTPUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
