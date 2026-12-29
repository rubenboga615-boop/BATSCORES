#!/usr/bin/env python3
"""python3 tisser.py <character.glb> <folder>: cuts her cloth for the engine. Reads the nets of the skirt and the sleeves out of her file and writes one
ThreadFit garment (.bytes) for each, made with ThreadFit's own tool (threadfit_materials, MIT)."""
import json, struct, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from threadfit_materials.adapter import make_panel
from threadfit_materials import codec

def rest(path):
    b = Path(path).read_bytes(); n = struct.unpack('<I', b[12:16])[0]; N = json.loads(b[20:20 + n])['nodes']; up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; seen = {}
    def at(i):
        if i in seen: return seen[i]
        x = N[i]; a, b_, c, w = x.get('rotation', [0, 0, 0, 1]); M = np.eye(4)
        M[:3, :3] = np.array([[1 - 2 * (b_ * b_ + c * c), 2 * (a * b_ - c * w), 2 * (a * c + b_ * w)], [2 * (a * b_ + c * w), 1 - 2 * (a * a + c * c), 2 * (b_ * c - a * w)], [2 * (a * c - b_ * w), 2 * (b_ * c + a * w), 1 - 2 * (a * a + b_ * b_)]]) * np.array(x.get('scale', [1, 1, 1]))
        M[:3, 3] = x.get('translation', [0, 0, 0]); seen[i] = at(up[i]) @ M if i in up else M; return seen[i]
    return {x['name']: at(i)[:3, 3] for i, x in enumerate(N) if 'name' in x}

def net(bones, name):
    W = 0
    while name(0, W) in bones: W += 1
    H = 0
    while name(H, 0) in bones: H += 1
    x = np.array([[bones[name(r, i)] for i in range(W)] for r in range(H)]); return np.stack([x[..., 0], -x[..., 2], x[..., 1]], -1)

if __name__ == '__main__':
    bones, out = rest(sys.argv[1]), Path(sys.argv[2])
    for file, name, stuff, fixed, reach in [
        ('jupe', lambda r, i: f'skirt{i}_{r}', '普通棉布', 1, 0.20),
        ('manche_l', lambda r, i: f'net_l_{r}_{i}_0', '真丝', 1, 0.11), ('manche_r', lambda r, i: f'net_r_{r}_{i}_0', '真丝', 1, 0.11)]:
        x = net(bones, name); h, w, _ = x.shape; pin = np.clip((np.arange(h) - fixed + 1) / (h - fixed), 0, 1)[:, None] * np.ones(w)
        z = make_panel(x, stuff, pin=pin, reach=reach, closed=True, clearance=0.004, passes=10); codec.write(out / f'{file}.bytes', [z]); print(file, h, 'x', w, 'knots')
