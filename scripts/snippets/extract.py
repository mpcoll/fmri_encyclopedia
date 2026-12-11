"""Extract the Python code of every CodeToggle in the topic pages.

Each snippet gets an id <section>__<page>__<n> (n counts the page's CodeToggles from 0) and is written to
<out>/<id>.py. Prints the number of snippets.

    python scripts/snippets/extract.py build/snippets
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOGGLE = re.compile(r"<CodeToggle[^>]*>(.*?)</CodeToggle>", re.S)
BLOCK = re.compile(r"```python\n(.*?)```", re.S)


def snippets():
    """Yield (id, source file, code) for every CodeToggle that holds Python code."""
    for mdx in sorted((ROOT / "src/content/topics").glob("*/*.mdx")):
        text = mdx.read_text()
        for i, toggle in enumerate(TOGGLE.finditer(text)):
            blocks = BLOCK.findall(toggle.group(1))
            if blocks:
                yield f"{mdx.parent.name}__{mdx.stem}__{i}", mdx, "\n".join(blocks)


if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "build/snippets")
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.py"):
        old.unlink()
    n = 0
    for sid, _, code in snippets():
        (out / f"{sid}.py").write_text(code)
        n += 1
    print(f"{n} snippets written to {out}")
