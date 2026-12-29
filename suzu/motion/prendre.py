"""Real movement for her clips. python3 prendre.py <folder of .bvh files> writes real.json beside this file.

The recordings are from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), free for research and commercial projects;
the database was created with funding from NSF EIA-0196217. BVH conversion by B. Hahne (cgspeed.com).

A clip is cut out, turned to face +Z, taken off its path, closed if it loops, and written in measures of her own legs:
where the hips are, how each part of the trunk is turned from standing straight, which way each limb points.
"""
import json, os, sys
import numpy as np

FPS = 60
# name: file, frame time factor (subjects 141 and 143 were taken at 60 a second, whatever the file says), from, to (seconds; frames for paces), kind
CLIPS = {
    "Idle_Loop": ("86_08", 1, 27.8, 32.0, "loop"),
    "Stroll_Loop": ("104_19", 1, 356, 501, "pace"),
    "Walk_Loop": ("08_08", 1, 57, 166, "pace"),
    "Trot_Loop": ("35_18", 1, 69, 163, "pace"),
    "Jog_Loop": ("16_46", 1, 12, 93, "pace"),
    "Run_Loop": ("104_48", 1, 26, 108, "pace"),
    "Kick": ("144_05", 1, 2.30, 3.90, "once"),
    "Punch_Left": ("143_23", 2, 3.38, 4.35, "once"),
    "Punch_Right": ("143_23", 2, 4.85, 5.80, "once"),
    "Wave": ("141_16", 2, 0.5, 4.3, "once"),
    "Cheer": ("80_43", 1, 4.9, 8.0, "once"),
    "Sit_Down": ("143_18", 1.55, 1.05, 2.33, "sit"),
    "Sit_Up": ("143_18", 1.55, 3.68, 4.65, "rise"),
    "Jump_Land": ("16_01", 1, 1.47, 2.45, "once"),
    "Dance_Loop": ("141_12", 2, 1.6, 8.4, "loop"),
}

def load(f):
    t = open(f).read().split(); N, P, O, C, st, i, pend = [], [], [], [], [], 0, 0
    while t[i] != "MOTION":
        w = t[i]
        if w in ("ROOT", "JOINT", "End"):
            N.append(t[i + 1] if w != "End" else N[st[-1]] + "_end"); P.append(st[-1] if st else -1); C.append([]); O.append(None); pend = len(N) - 1; i += 2; continue
        if w == "{": st.append(pend)
        elif w == "}": st.pop()
        elif w == "OFFSET": O[st[-1]] = [float(x) for x in t[i + 1:i + 4]]; i += 4; continue
        elif w == "CHANNELS": n = int(t[i + 1]); C[st[-1]] = t[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    F, dt = int(t[i + 2]), float(t[i + 5]); return N, P, np.array(O), C, dt, np.array(t[i + 6:], float).reshape(F, -1)

def rot(a, ang):
    c, s = np.cos(ang), np.sin(ang); R = np.zeros((len(ang), 3, 3)); i = "XYZ".index(a); j, k = (i + 1) % 3, (i + 2) % 3
    R[:, i, i] = 1; R[:, j, j] = c; R[:, k, k] = c; R[:, j, k] = -s; R[:, k, j] = s; return R

def bodies(f):
    N, P, O, C, dt, D = load(f); F = len(D); pos, R, q = [], [], 0
    for i in range(len(N)):
        r, p = np.tile(np.eye(3), (F, 1, 1)), np.tile(O[i], (F, 1))
        for c in C[i]:
            if c.endswith("position"): p[:, "XYZ".index(c[0])] = D[:, q]
            else: r = r @ rot(c[0], np.radians(D[:, q]))
            q += 1
        if P[i] >= 0: p = pos[P[i]] + np.einsum("fij,fj->fi", R[P[i]], p); r = R[P[i]] @ r
        pos.append(p); R.append(r)
    return N, np.stack(pos, 1), np.stack(R, 1), dt

def quat(R):
    out = []
    for m in R:
        k = np.array([[m[0,0]-m[1,1]-m[2,2],0,0,0],[m[0,1]+m[1,0],m[1,1]-m[0,0]-m[2,2],0,0],[m[0,2]+m[2,0],m[1,2]+m[2,1],m[2,2]-m[0,0]-m[1,1],0],[m[2,1]-m[1,2],m[0,2]-m[2,0],m[1,0]-m[0,1],m[0,0]+m[1,1]+m[2,2]]]) / 3
        w, v = np.linalg.eigh(k); q = v[:, -1]
        if out and np.dot(out[-1], q) < 0: q = -q
        out.append(q)
    return np.array(out)

def unit(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)

def smooth(a, s):
    k = np.exp(-0.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); n = 3 * s
    b = np.concatenate([np.repeat(a[:1], n, 0), a, np.repeat(a[-1:], n, 0)]); return np.apply_along_axis(lambda c: np.convolve(c, k, "valid"), 0, b)

def take(folder, name, f, factor, a, b, kind):
    seat = kind if kind in ("sit", "rise") else ""; kind = "once" if seat else kind
    N, p, R, dt = bodies(f"{folder}/{f}.bvh"); dt *= factor; I = N.index; T = R[0].transpose(0, 2, 1); still = p[0]
    n = lambda x, y: np.linalg.norm(still[I(x)] - still[I(y)]); size = 0.785 / ((n("LeftUpLeg", "LeftLeg") + n("LeftLeg", "LeftFoot") + n("RightUpLeg", "RightLeg") + n("RightLeg", "RightFoot")) / 2)
    p = p[1:] * size; R = R[1:]
    if kind != "pace": a, b = int(a / dt), int(b / dt)
    over = int(0.9 / dt) if kind == "loop" else 0; lo, hi = max(0, a - 20), min(len(p), b + over + 20)
    low = np.percentile(np.minimum(p[lo:hi, I("LeftFoot"), 1], p[lo:hi, I("RightFoot"), 1]), 8)
    hip = (p[:, I("LeftUpLeg")] + p[:, I("RightUpLeg")]) / 2
    ch = {"hip": hip - [0, low, 0]}
    for s, w in (("l", "Left"), ("r", "Right")):
        th, ca, an = p[:, I(w + "UpLeg")], p[:, I(w + "Leg")], p[:, I(w + "Foot")]
        ch["ankle_" + s] = an - th; ch["knee_" + s] = ca - th
        ch["upper_" + s] = unit(p[:, I(w + "ForeArm")] - p[:, I(w + "Arm")]); ch["fore_" + s] = unit(p[:, I(w + "Hand")] - p[:, I(w + "ForeArm")])
    turns = {"pelvis": "Hips", "low": "LowerBack", "mid": "Spine", "chest": "Spine1", "neck": "Neck1", "head": "Head", "foot_l": "LeftFoot", "foot_r": "RightFoot", "hand_l": "LeftHand", "hand_r": "RightHand", "arm_l": "LeftArm", "arm_r": "RightArm", "thigh_l": "LeftUpLeg", "thigh_r": "RightUpLeg"}
    for k, j in turns.items(): ch[k] = quat((R[lo:hi, I(j)] @ T[I(j)]))
    for k in ch:
        if k not in turns: ch[k] = ch[k][lo:hi]
        ch[k] = smooth(ch[k], max(1, round((0.016 if kind != "loop" else 0.03) / dt)))
        if k in turns or k[:4] in ("uppe", "fore"): ch[k] = unit(ch[k])
    a -= lo; b -= lo; speed = 0.0
    side = p[lo:hi, I("LeftUpLeg")] - p[lo:hi, I("RightUpLeg")]; yaw = np.unwrap(np.arctan2(-side[:, 2], side[:, 0]))
    if kind == "pace": d = ch["hip"][b] - ch["hip"][a]; face = np.arctan2(d[0], d[2]); speed = float(np.hypot(d[0], d[2]) / ((b - a) * dt))
    else: face = float(np.median(yaw[a:b])) if kind == "loop" else float(yaw[a:a + 8].mean())
    c, s = np.cos(-face), np.sin(-face); M = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); mq = np.array([0, np.sin(-face / 2), 0, np.cos(-face / 2)])
    def mul(x, y): return np.stack([x[3]*y[:,0]+x[0]*y[:,3]+x[1]*y[:,2]-x[2]*y[:,1], x[3]*y[:,1]-x[0]*y[:,2]+x[1]*y[:,3]+x[2]*y[:,0], x[3]*y[:,2]+x[0]*y[:,1]-x[1]*y[:,0]+x[2]*y[:,3], x[3]*y[:,3]-x[0]*y[:,0]-x[1]*y[:,1]-x[2]*y[:,2]], 1)
    for k in ch: ch[k] = mul(mq, ch[k]) if k in turns else ch[k] @ M.T
    long = (b - a) * dt; count = round(long * FPS); at = a + np.arange(count + 1) * (b - a) / count
    pick = lambda v, x: np.stack([np.interp(x, np.arange(len(v)), v[:, i]) for i in range(v.shape[1])], 1)
    out = {}
    for k, v in ch.items():
        w = pick(v, at)
        if kind == "pace":
            u = np.linspace(0, 1, count + 1)[:, None]
            if k in turns and np.dot(w[0], w[-1]) < 0: raise SystemExit("turn flips")
            w = w - (w[-1] - w[0]) * (u - 0.5) if k != "hip" else w - (w[-1] - w[0]) * u
        if kind == "loop":
            # The end goes over into what came before the beginning.
            m = int(0.9 * FPS); tail = pick(v, np.minimum(b + np.arange(m) / (dt * FPS), len(v) - 1)); u = (np.arange(m) / m)[:, None]; u = u * u * (3 - 2 * u)
            w[:m] = tail * (1 - u) + w[:m] * u; w[-1] = w[0]
        if k in turns or k[:4] in ("uppe", "fore"): w = unit(w)
        out[k] = w
    h = out["hip"]; h[:, [0, 2]] -= h[:, [0, 2]].mean(0) if kind != "once" else h[0, [0, 2]]
    if seat:
        # Onto the bench of the game: her feet where moves.ts has them (SEATED), her hips from standing over them to the seat and back; the way there is the person's.
        feet = [h + out["ankle_l"], h + out["ankle_r"]]; mid = (feet[0] + feet[1]) / 2; rel = h - mid; down, up_ = (-1, 0) if seat == "sit" else (0, -1)
        u = (rel[:, 1] - rel[up_, 1]) / (rel[down, 1] - rel[up_, 1]); w = (rel[:, 2] - rel[up_, 2]) / (rel[down, 2] - rel[up_, 2])
        h = np.stack([rel[:, 0] - rel[down, 0], 0.774 - u * (0.774 - 0.467), 0.380 - w * 0.380], 1); out["hip"] = h
        for k, foot, goal in (("ankle_l", feet[0], [0.085, 0.385]), ("ankle_r", feet[1], [-0.080, 0.345])):
            # An ankle is given from its own hip joint, and that is half her hips' width off the middle.
            w_ = out["pelvis"]; s = 0.085 if k == "ankle_l" else -0.085; half = s * np.stack([1 - 2 * (w_[:, 1]**2 + w_[:, 2]**2), 2 * (w_[:, 0]*w_[:, 1] + w_[:, 3]*w_[:, 2]), 2 * (w_[:, 0]*w_[:, 2] - w_[:, 3]*w_[:, 1])], 1)
            foot = foot + half; foot = foot - foot[down]; out[k] = np.stack([goal[0] + foot[:, 0], np.maximum(0, foot[:, 1]), goal[1] + foot[:, 2]], 1) - h - half
            far = np.linalg.norm(out[k], axis=1, keepdims=True); out[k] *= np.minimum(1, 0.782 / far)
        # Whoever sat down looked at the floor all the way; she keeps her eyes up.
        for k, by in (("head", 0.60), ("neck", 0.45), ("chest", 0.20), ("mid", 0.10)):
            w_ = out[k] * np.where(out[k][:, 3:] < 0, -1, 1); out[k] = unit(w_ * (1 - by) + np.array([0, 0, 0, by]))
    if name == "Idle_Loop":
        # Whoever stood there stood with soft knees; she stands up straight.
        room = lambda x: max(np.linalg.norm(out[k] - [0, x, 0], axis=1).max() for k in ("ankle_l", "ankle_r")); x = 0.0
        while room(x + 0.001) < 0.779: x += 0.001
        h[:, 1] += x
        for k in ("ankle_l", "ankle_r"): out[k][:, 1] -= x
    if kind == "pace":
        # It begins when the left foot comes down.
        ahead = out["ankle_l"][:-1, 2] + h[:-1, 2]; k0 = int(np.argmax(ahead))
        for k in out: w = np.roll(out[k][:-1], -k0, 0); out[k] = np.concatenate([w, w[:1]])
    print(f"{name:12s} {f} {long:.2f} s  speed {speed:.2f} m/s  hips {h[:,1].min():.2f}-{h[:,1].max():.2f}")
    return {"seconds": round(count / FPS, 4), "speed": round(speed, 3), "loop": kind != "once", "file": f, "frames": {k: [[round(float(x), 4) for x in r] for r in v] for k, v in out.items()}}

if __name__ == "__main__":
    only = sys.argv[2:] or CLIPS
    json.dump({n: take(sys.argv[1], n, *CLIPS[n]) for n in only}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "real.json"), "w"), separators=(",", ":"))
