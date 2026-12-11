"""The group z map of reporting__coordinates-labels__0 (2 mm MNI; peaks at z 6, 5.5, -4.5 and a sub-threshold blob of z 2.4)."""
import runpy
from pathlib import Path
import fixturelib as F

runpy.run_path(str(Path(F.__file__).parent / "fixtures" / "reporting__coordinates-labels__0.py"))
