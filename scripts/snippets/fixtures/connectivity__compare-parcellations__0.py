"""The same four resting runs, true parcels and brain mask as the parcellations page (see that setup script)."""
import runpy
from pathlib import Path
import fixturelib as F

runpy.run_path(str(Path(F.__file__).parent / "fixtures" / "connectivity__parcellations__0.py"))
