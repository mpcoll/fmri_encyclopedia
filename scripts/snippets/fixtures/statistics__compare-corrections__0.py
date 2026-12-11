"""The same group data as statistics__cluster-inference__0 (25 patients, 25 controls, cl_ files)."""
import runpy
from pathlib import Path
import fixturelib as F

runpy.run_path(str(Path(F.__file__).parent / "fixtures" / "statistics__cluster-inference__0.py"))
