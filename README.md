# fMRI Encyclopedia

An interactive website explaining every step of an fMRI study, from the BOLD signal
to reporting, with a focus on analysis and on the choices and trade-offs between
methods. Aimed at graduate students and researchers who use fMRI; code examples use
Python ([Nilearn](https://nilearn.github.io)), with preprocessing based on fMRIPrep.

Sister project of the [EEG Encyclopedia](https://github.com/mpcoll/eeg_encyclopedia), and built on the same site.

**Site:** https://mpcoll.github.io/fmri_encyclopedia/ (once deployed)

**Status:** structure drafted, no content pages yet. See [PLAN.md](PLAN.md) for the full structure and roadmap, and [CONTRIBUTING.md](CONTRIBUTING.md) to run the site locally or write a page.

## Disclaimer

The fMRI Encyclopedia is an educational resource, not an authoritative source. Always check its
suggestions against the scientific literature and your toolbox's documentation before relying on them.
Code examples are written and checked with Nilearn 0.14 (see `src/data/versions.ts`); functions
and defaults change between versions, so check that they have not changed in yours before using them.

## License

- Code: [MIT](LICENSE)
- Written content: [CC BY 4.0](LICENSE-CONTENT)
