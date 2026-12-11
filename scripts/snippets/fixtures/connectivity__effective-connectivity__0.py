"""The same threat/safe cue run, seed and target as the PPI page (see that setup script)."""
import runpy
from pathlib import Path
import fixturelib as F

runpy.run_path(str(Path(F.__file__).parent / "fixtures" / "connectivity__ppi__0.py"))
