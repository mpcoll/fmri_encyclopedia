"""Run every Python snippet of the site, each in a fresh folder after its setup script.

For a snippet <id>, fixtures/<id>.py (if it exists) runs first in the same empty folder and creates the files
the snippet reads; the snippet then runs unchanged in a new process. A snippet passes when it exits without an
error within the time limit. Deprecation and future warnings raised by Nilearn are collected, so code that will
break in the next release shows up before it does.

    python scripts/snippets/run.py                  # all snippets
    python scripts/snippets/run.py --only analysis  # ids containing "analysis"
    python scripts/snippets/run.py --jobs 4 --report build/snippet-report

Writes <report>/report.json and <report>/report.md, and exits with status 1 if any snippet fails.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from extract import snippets  # noqa: E402

PRELUDE = "import matplotlib\nmatplotlib.use('Agg')\n"
WARN = re.compile(r"^(.*?):\d+: (DeprecationWarning|FutureWarning): (.*)$", re.M)


def tail(text: str, n: int = 25) -> str:
    return "\n".join(text.strip().splitlines()[-n:])


THREADS = ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS")


def run_one(sid: str, code: str, timeout: int, threads: int) -> dict:
    env = dict(os.environ, PYTHONPATH=str(HERE), MPLBACKEND="Agg", PYTHONHASHSEED="0")
    # Snippets run side by side: one BLAS thread each, unless the caller set otherwise.
    for var in THREADS:
        env.setdefault(var, str(threads))
    fixture = HERE / "fixtures" / f"{sid}.py"
    res = {"id": sid, "status": "pass", "seconds": 0.0, "setup": fixture.exists(), "warnings": [], "error": ""}
    with tempfile.TemporaryDirectory(prefix=f"snip-{sid}-") as tmp:
        t0 = time.time()
        steps = []
        if fixture.exists():
            steps.append(("setup", fixture.read_text()))
        steps.append(("snippet", PRELUDE + code))
        for step, src in steps:
            path = Path(tmp) / f"_{step}.py"
            path.write_text(src)
            left = max(timeout - (time.time() - t0), 1)
            cmd = [sys.executable, "-W", "always::DeprecationWarning", "-W", "always::FutureWarning", path.name]
            try:
                p = subprocess.run(cmd, cwd=tmp, env=env, capture_output=True, text=True, timeout=left)
            except subprocess.TimeoutExpired:
                res.update(status="timeout", error=f"{step} exceeded {timeout} s")
                break
            if step == "snippet":
                warns = {f"{w[1]}: {w[2].strip()}" for w in WARN.findall(p.stderr) if "nilearn" in w[0] or "nilearn" in w[2]}
                res["warnings"] = sorted(warns)
                res["stdout"] = tail(p.stdout, 15)
            if p.returncode != 0:
                res.update(status="setup-error" if step == "setup" else "fail", error=tail(p.stderr))
                break
        res["seconds"] = round(time.time() - t0, 1)
    return res


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", default="", help="run only snippets whose id contains this text")
    ap.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) // 2))
    ap.add_argument("--timeout", type=int, default=600, help="seconds per snippet, setup included")
    ap.add_argument("--report", default="build/snippet-report")
    args = ap.parse_args()

    todo = [(sid, code) for sid, _, code in snippets() if args.only in sid]
    if not todo:
        print("no snippet matches", args.only)
        return 1
    # Warm the shared download cache once before running in parallel.
    if any((HERE / "fixtures" / f"{sid}.py").exists() for sid, _ in todo):
        import fixturelib

        fixturelib.real_run()
        if any(sid.startswith("reporting__") for sid, _ in todo):
            fixturelib.harvard_oxford()

    results = []
    with ThreadPoolExecutor(args.jobs) as pool:
        threads = max(1, (os.cpu_count() or 1) // args.jobs)
        for r in pool.map(lambda t: run_one(t[0], t[1], args.timeout, threads), todo):
            mark = {"pass": "ok  ", "fail": "FAIL", "timeout": "TIME", "setup-error": "SETUP"}[r["status"]]
            print(f"{mark} {r['seconds']:6.1f}s {r['id']}" + (f"  ({len(r['warnings'])} warnings)" if r["warnings"] else ""), flush=True)
            results.append(r)

    import nilearn

    out = Path(args.report)
    out.mkdir(parents=True, exist_ok=True)
    summary = {
        "nilearn": nilearn.__version__,
        "python": sys.version.split()[0],
        "total": len(results),
        "passed": sum(r["status"] == "pass" for r in results),
        "with_warnings": sum(bool(r["warnings"]) for r in results),
    }
    (out / "report.json").write_text(json.dumps({"summary": summary, "results": results}, indent=2))
    lines = [
        f"# Snippet run: {summary['passed']} of {summary['total']} passed",
        "",
        f"Nilearn {summary['nilearn']}, Python {summary['python']}. {summary['with_warnings']} snippets raised Nilearn deprecation warnings.",
        "",
    ]
    for r in results:
        if r["status"] != "pass":
            lines += [f"## {r['status'].upper()}: {r['id']}", "", "```", r["error"], "```", ""]
    warned = [r for r in results if r["warnings"]]
    if warned:
        lines += ["## Deprecation warnings", ""]
        for r in warned:
            lines += [f"- **{r['id']}**"] + [f"  - {w}" for w in r["warnings"]]
    (out / "report.md").write_text("\n".join(lines) + "\n")
    print(f"\n{summary['passed']} of {summary['total']} passed; report in {out}/report.md")
    return 0 if summary["passed"] == summary["total"] else 1


if __name__ == "__main__":
    sys.exit(main())
