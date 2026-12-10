"""Stage 2 of the real-group data: pack the region series and confounds of OpenNeuro ds000228 for the browser.

Reads the output of extract_group_rois.py and the fMRIPrep confounds files, drops the volumes fMRIPrep flagged as
non-steady-state, and writes public/demo-data/real-group/core.json (regions, participants, region series, confounds)
and aroma.json (the region series, and the white-matter, CSF and global signals, after non-aggressive ICA-AROMA). Series are stored as base64 integers with one
scale per column: int8 for regions (changes single-participant correlations by less than about 0.01), int16 for confounds.

Usage: python scripts/make_real_group.py <group folder> <confounds folder> <participants.tsv> <out folder>
"""
import base64, json, os, sys
import numpy as np, pandas as pd

GROUP, CONF, PARTS, OUT = sys.argv[1:5]
CONF_COLS = ["trans_x", "trans_y", "trans_z", "rot_x", "rot_y", "rot_z", "white_matter", "csf", "global_signal"]
CONF_COLS += [f"w_comp_cor_{k:02d}" for k in range(5)] + [f"c_comp_cor_{k:02d}" for k in range(5)]
CONF_COLS += ["framewise_displacement", "std_dvars"]
AROMA_CONF = ["white_matter", "csf", "global_signal"]


def pack(a, dtype):
    a = np.asarray(a, float)
    a = a - a.mean(0)
    lim = np.iinfo(dtype).max
    scale = np.abs(a).max(0) / lim
    scale[scale == 0] = 1
    q = np.round(a / scale).astype(dtype)
    return base64.b64encode(q.tobytes()).decode(), [float(f"{s:.6g}") for s in scale]


def main():
    rois = json.load(open(f"{GROUP}/rois.json"))
    parts = pd.read_csv(PARTS, sep="\t").set_index("participant_id")
    core, aroma = [], []
    for sub in parts.index:
        f = f"{GROUP}/{sub}.npz"
        if not os.path.exists(f):
            print("missing", sub)
            continue
        z = np.load(f)
        c = pd.read_csv(f"{CONF}/{sub}_task-pixar_desc-confounds_timeseries.tsv", sep="\t")
        nss = [k for k in c.columns if k.startswith("non_steady_state")]
        drop = int(max(np.flatnonzero(c[nss].to_numpy().any(1))) + 1) if nss else 0
        conf = pd.DataFrame({k: (c[k] if k in c else 0.0) for k in CONF_COLS}).iloc[drop:].fillna(0).to_numpy(float).copy()
        conf[0, CONF_COLS.index("framewise_displacement")] = 0
        conf[0, CONF_COLS.index("std_dvars")] = 0
        ts, ar = z["ts"][drop:], z["aroma"][drop:]
        fd = conf[1:, CONF_COLS.index("framewise_displacement")]
        p = parts.loc[sub]
        tsb, tss = pack(ts, np.int8)
        cb, cs = pack(conf, np.int16)
        arb, ars = pack(ar, np.int8)
        # Clean the tissue signals the same way as the regions (all components fitted, noise share removed).
        mix, noise = z["mix"].astype(float), list(z["noise"])
        tis = c[AROMA_CONF].fillna(0).to_numpy(float)
        X = np.column_stack([np.ones(len(mix)), mix])
        beta = np.linalg.lstsq(X, tis, rcond=None)[0]
        tis_clean = (tis - mix[:, noise] @ beta[1:][noise] if noise else tis)[drop:]
        acb, acs = pack(tis_clean, np.int16)
        core.append({"id": sub, "age": round(float(p.Age), 2), "sex": p.Gender, "group": p.Child_Adult, "nVol": len(ts),
                     "meanFd": round(float(fd.mean()), 4), "nComp": int(z["n_comp"]), "nNoise": int(z["n_noise"]),
                     "ts": tsb, "tsScale": tss, "conf": cb, "confScale": cs})
        aroma.append({"id": sub, "ts": arb, "tsScale": ars, "conf": acb, "confScale": acs})
    os.makedirs(OUT, exist_ok=True)
    meta = {"source": "OpenNeuro ds000228 (Richardson et al., 2018), fMRIPrep 21.0.2 derivatives, PDDL",
            "tr": 2.0, "rois": rois, "confNames": CONF_COLS}
    json.dump({**meta, "subjects": core}, open(f"{OUT}/core.json", "w"), separators=(",", ":"))
    json.dump({"confNames": AROMA_CONF, "subjects": aroma}, open(f"{OUT}/aroma.json", "w"), separators=(",", ":"))
    print(len(core), "participants;", {g: sum(s["group"] == g for s in core) for g in ("child", "adult")})


main()
