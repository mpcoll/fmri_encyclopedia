"""Stage 2 of the real whole-brain group data: per-participant cortical maps for the group-analysis demos.

Reads the cleaned fsaverage4 series written by extract_group_surface.py and writes public/demo-data/real-surface/:

  mesh.json   fsaverage4 inflated and mid-thickness coordinates, faces, sulcal depth, vertex areas, the cortex
              mask (Yeo et al. 2011 medial wall removed), Yeo 7-network and Desikan-Killiany labels (TemplateFlow).
  meta.json   participants (age, sex, group, mean FD, theory-of-mind booklet score, false-belief group), the seed,
              and for each map its int8 scale.
  <map>.bin   int8, participants x cortical vertices, value = round(map / scale). Maps:
                seed      Fisher z of the correlation with a posterior cingulate seed, whole film;
                seed_h1   the same, first half of the film; seed_h2: second half;
                isc       Fisher z of leave-one-out intersubject correlation: each participant's series against
                          the mean series of all the other participants.
              Each map is smoothed with two passes of neighbour averaging on the fsaverage4 mesh first. fMRIPrep left
              a few vertices without signal in some participants (about 0.5% of values); there the map is filled
              from neighbouring vertices, and vertices empty in more than 15 participants are dropped.

Usage: python scripts/make_real_surface.py <surface work folder> <templateflow folder> <participants.tsv> <core.json>
"""
import json, os, sys
import numpy as np, pandas as pd, nibabel as nib
from nilearn import datasets, surface

WORK, TF, PARTS, CORE = sys.argv[1:5]
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "demo-data", "real-surface")
N4 = 2562
SEED = [(-6.0, -52.0, 28.0), (6.0, -52.0, 28.0)]  # posterior cingulate / precuneus, both hemispheres
SEED_R = 10.0
MAX_MISSING = 15  # a vertex is kept if at most this many participants lack signal there

os.makedirs(OUT, exist_ok=True)
f4 = datasets.fetch_surf_fsaverage("fsaverage4")
f5 = datasets.fetch_surf_fsaverage("fsaverage5")
infl, mid, faces, sulc, area = [], [], [], [], []
for k, name in enumerate(("left", "right")):
    inf = surface.load_surf_mesh(f4[f"infl_{name}"])
    infl.append(inf.coordinates)
    faces.append(inf.faces + k * N4)
    pial = surface.load_surf_mesh(f5[f"pial_{name}"]).coordinates[:N4]
    white = surface.load_surf_mesh(f5[f"white_{name}"]).coordinates[:N4]
    mid.append((pial + white) / 2)
    sulc.append(surface.load_surf_data(f4[f"sulc_{name}"]))
    area.append(surface.load_surf_data(f4[f"area_{name}"]))
infl, mid, faces, sulc, area = (np.vstack(infl), np.vstack(mid), np.vstack(faces), np.concatenate(sulc), np.concatenate(area))


def labels(fname, first=None):
    out, names = [], None
    for h in "LR":
        g = nib.load(f"{TF}/tpl-fsaverage_hemi-{h}_{fname}")
        d = g.darrays[0].data.astype(int)
        out.append(d[:first] if first else d)
        names = g.labeltable.get_labels_as_dict()
    return np.concatenate(out), names


yeo, yeo_names = labels("den-10k_atlas-Yeo2011_seg-7n_dseg.label.gii", N4)
dk, dk_names = labels("den-10k_atlas-Desikan2006_seg-aparc_dseg.label.gii", N4)  # the den-3k file is not in nilearn vertex order
medial = np.array([yeo_names.get(int(v), "") == "FreeSurfer_Defined_Medial_Wall" or int(v) == 0 for v in yeo])

subs = [f"sub-pixar{i:03d}" for i in range(1, 156)]
ts = np.stack([np.load(f"{WORK}/{s}.npz")["ts"].astype(np.float32) for s in subs])  # subjects x vertices x time
sds = np.stack([np.load(f"{WORK}/{s}.npz")["sd"] for s in subs])
valid = sds > 0  # subjects x vertices: fMRIPrep left a few vertices empty in some participants
cortex = ~medial & ((~valid).sum(0) <= MAX_MISSING)
cv = np.flatnonzero(cortex)
print("filled participant-vertex values", int((~valid[:, cv]).sum()), "of", valid[:, cv].size)
print("cortical vertices", len(cv), "of", 2 * N4)

# Mesh neighbours for smoothing (cortex only).
nbr = [set() for _ in range(2 * N4)]
for a, b, c in faces:
    for u, v in ((a, b), (b, c), (a, c)):
        nbr[u].add(v)
        nbr[v].add(u)


def fill(m, ok):
    """Fills cortical vertices where ok is False with the mean of their filled neighbours, repeatedly."""
    m = m.copy()
    ok = ok.copy()
    while not ok[cv].all():
        new_ok = ok.copy()
        for v in cv:
            if not ok[v]:
                nb = [u for u in nbr[v] if cortex[u] and ok[u]]
                if nb:
                    m[v] = m[nb].mean()
                    new_ok[v] = True
        ok = new_ok
    return m


def smooth(m, passes=2):
    m = m.copy()
    for _ in range(passes):
        new = m.copy()
        for v in cv:
            nb = [u for u in nbr[v] if cortex[u]]
            new[v] = (m[v] + m[nb].sum()) / (1 + len(nb))
        m = new
    return m


def zcorr(x, y):
    """Correlation of each row of x with the vector y (both already z-scored over the same samples)."""
    x = (x - x.mean(1, keepdims=True)) / x.std(1, keepdims=True).clip(1e-9)
    y = (y - y.mean()) / max(y.std(), 1e-9)
    return np.arctanh(np.clip((x * y).mean(1), -0.999, 0.999))


seed_v = np.zeros(2 * N4, bool)
for c in SEED:
    seed_v |= (np.linalg.norm(mid - np.array(c), axis=1) < SEED_R) & cortex
print("seed vertices", seed_v.sum())
T = ts.shape[2]
halves = {"seed": slice(0, T), "seed_h1": slice(0, T // 2), "seed_h2": slice(T // 2, T)}
maps = {k: np.zeros((len(subs), 2 * N4), np.float32) for k in list(halves) + ["isc"]}
total = ts[:, cv].sum(0)  # empty series are all zero, so they add nothing
count = valid[:, cv].sum(0)
for i in range(len(subs)):
    x = ts[i]
    ok = valid[i]
    sv = seed_v & ok
    for k, sl in halves.items():
        m = np.zeros(2 * N4)
        m[cv] = zcorr(x[cv, sl], x[sv, sl].mean(0))
        maps[k][i] = smooth(fill(m, ok))
    others = (total - x[cv]) / (count - ok[cv])[:, None]
    m = np.zeros(2 * N4)
    xc = (x[cv] - x[cv].mean(1, keepdims=True)) / x[cv].std(1, keepdims=True).clip(1e-9)
    oc = (others - others.mean(1, keepdims=True)) / others.std(1, keepdims=True).clip(1e-9)
    m[cv] = np.arctanh(np.clip((xc * oc).mean(1), -0.999, 0.999))
    maps["isc"][i] = smooth(fill(m, ok))

scales = {}
for k, m in maps.items():
    vals = m[:, cv]
    scale = float(np.percentile(np.abs(vals), 99.95) / 127)
    q = np.clip(np.round(vals / scale), -127, 127).astype(np.int8)
    q.tofile(f"{OUT}/{k}.bin")
    scales[k] = scale
    print(k, "scale", round(scale, 5), "range", vals.min().round(3), vals.max().round(3), "clipped", int((np.abs(vals / scale) > 127).sum()))

core = json.load(open(CORE))
part = pd.read_csv(PARTS, sep="\t").set_index("participant_id")
fd = {s["id"]: s.get("meanFd") for s in core["subjects"]} if "subjects" in core else {}


def num(v):
    try:
        f = float(v)
        return None if np.isnan(f) else round(f, 3)
    except (TypeError, ValueError):
        return None


people = []
for s in subs:
    r = part.loc[s]
    people.append({
        "id": s, "age": round(float(r["Age"]), 2), "sex": r["Gender"], "group": r["Child_Adult"],
        "ageGroup": r["AgeGroup"], "meanFd": fd.get(s), "tom": num(r["ToM Booklet-Matched"]),
        "fb": None if str(r["FB_Group"]) in ("nan", "n/a") else r["FB_Group"],
    })
json.dump({
    "nVertices": 2 * N4, "cortex": cv.tolist(), "seed": {"centres": SEED, "radiusMm": SEED_R, "vertices": np.flatnonzero(seed_v).tolist()},
    "nVolumes": int(T), "filled": int((~valid[:, cv]).sum()), "tr": 2.0, "smoothingPasses": 2, "scales": scales, "participants": people,
}, open(f"{OUT}/meta.json", "w"), separators=(",", ":"))
r1 = lambda a: np.round(a).astype(int).tolist()
json.dump({
    "infl": r1(infl), "mid": r1(mid), "faces": faces.tolist(), "sulc": np.round(sulc, 2).tolist(), "area": np.round(area, 2).tolist(),
    "yeo": yeo.tolist(), "yeoNames": {int(k): v for k, v in yeo_names.items()},
    "dk": dk.tolist(), "dkNames": {int(k): v for k, v in dk_names.items()},
}, open(f"{OUT}/mesh.json", "w"), separators=(",", ":"))
print("wrote", OUT)
