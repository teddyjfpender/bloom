"""Optional offline pass over the forge and lighting output.

Run after casting and tracing. The browser still reads standard gzip.
Install zopfli in a local environment for this step only.
"""
import gzip
import os
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import zopfli.gzip


def compact(path):
    before = path.read_bytes()
    raw = gzip.decompress(before)
    after = zopfli.gzip.compress(raw, numiterations=6)
    if len(after) < len(before):
        if gzip.decompress(after) != raw:
            raise ValueError(f"Round trip failed for {path}")
        if path.read_bytes() != before:
            raise RuntimeError(f"Another build updated {path}")
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(after)
        tmp.replace(path)
    size = path.stat().st_size
    print(path.name, len(before), "->", size, flush=True)
    return size


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    packs = sorted([root / "light.bin", *(root / "casts").glob("*.bin")],
                   key=lambda p: p.stat().st_size, reverse=True)
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as jobs:
        print("Total bytes", sum(jobs.map(compact, packs)))
