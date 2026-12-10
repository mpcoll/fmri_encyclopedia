"""Build the companion notebooks in notebooks/ from the cell sources below.

Run from the repository root:  python data/scripts/build_notebooks.py
Notebooks are committed without outputs; CI executes them to check they run.

Add one function per notebook (see the eeg_encyclopedia repository for a worked example), and
call it under __main__. Each notebook should install Nilearn when it is missing (e.g. on Colab),
download an open dataset with nilearn.datasets, and reproduce the analysis of its page.
"""

from pathlib import Path

import nbformat as nbf

COLAB = "https://colab.research.google.com/github/mpcoll/fmri_encyclopedia/blob/main/"


def write(nb, path):
    nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    nbf.write(nb, path)
    print("Wrote", path)


if __name__ == "__main__":
    pass  # no notebooks yet
