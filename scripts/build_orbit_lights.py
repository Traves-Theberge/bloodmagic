#!/usr/bin/env python3
"""Reduce the bundled Black Marble mosaic to the night lights used by the orbit plate.

Reads docs/web_map_studio/data/globe/night.jpg (5400 x 2700) and writes one byte
per 10 arc minute cell, north to south from 180 W, gzip compressed. A cell holds the
square root of its warm light above the mosaic's blue background, not a radiance.
Requires numpy and pillow.
"""
import gzip
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "docs"


def main():
    image = Image.open(ROOT / "web_map_studio/data/globe/night.jpg").convert("RGB")
    rgb = np.asarray(image, dtype="f4") / 255
    # City light is yellow to white. Moonlit land, ice and sea are blue.
    warm = np.clip(np.minimum(rgb[..., 0], rgb[..., 1] * 1.15) - 0.62 * rgb[..., 2] - 0.045, 0, None)
    grid = np.asarray(Image.fromarray(warm).resize((2160, 1080), Image.Resampling.BOX))
    assert grid.shape == (1080, 2160)
    level = np.sqrt(np.clip(grid * 2.6, 0, 1))
    level[level < 0.09] = 0
    data = np.round(level * 63).astype("u1") * 4
    out = ROOT / "web_physics_sim/lights.u8.gz"
    out.write_bytes(gzip.compress(data.tobytes(), 9, mtime=0))
    print(out, out.stat().st_size, "bytes", f"{(data > 0).mean():.3%} lit")


if __name__ == "__main__":
    main()
