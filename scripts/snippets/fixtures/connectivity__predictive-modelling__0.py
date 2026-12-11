"""The same 80 participants' region time series, regions table and motion as the fc-estimators page (see that setup script)."""
import runpy
from pathlib import Path
import fixturelib as F

runpy.run_path(str(Path(F.__file__).parent / "fixtures" / "connectivity__fc-estimators__0.py"))
