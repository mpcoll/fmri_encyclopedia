/**
 * Central bibliography. Cite in MDX with <Cite id="..." /> and list with
 * <References ids={[...]} />. Every DOI here is checked against Crossref (data/scripts/verify_references.py).
 */
export interface Reference {
  /** Full author list as it should be printed (APA-style). */
  authors: string;
  /** Short form used in in-text citations, e.g. "Cohen" or "Tallon-Baudry et al.". */
  short: string;
  year: number;
  title: string;
  /** Journal or publisher. */
  source: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  /** Is it a book (title italicized instead of source)? */
  book?: boolean;
}

export const references: Record<string, Reference> = {
  abraham2014: {
    authors: 'Abraham, A., Pedregosa, F., Eickenberg, M., Gervais, P., Mueller, A., Kossaifi, J., Gramfort, A., Thirion, B., & Varoquaux, G.',
    short: 'Abraham et al.',
    year: 2014,
    title: 'Machine learning for neuroimaging with scikit-learn',
    source: 'Frontiers in Neuroinformatics',
    volume: '8',
    pages: '14',
    doi: '10.3389/fninf.2014.00014',
  },
  eklund2016: {
    authors: 'Eklund, A., Nichols, T. E., & Knutsson, H.',
    short: 'Eklund et al.',
    year: 2016,
    title: 'Cluster failure: Why fMRI inferences for spatial extent have inflated false-positive rates',
    source: 'Proceedings of the National Academy of Sciences',
    volume: '113',
    issue: '28',
    pages: '7900–7905',
    doi: '10.1073/pnas.1602413113',
  },
  esteban2019: {
    authors: 'Esteban, O., Markiewicz, C. J., Blair, R. W., Moodie, C. A., Isik, A. I., Erramuzpe, A., Kent, J. D., Goncalves, M., DuPre, E., Snyder, M., Oya, H., Ghosh, S. S., Wright, J., Durnez, J., Poldrack, R. A., & Gorgolewski, K. J.',
    short: 'Esteban et al.',
    year: 2019,
    title: 'fMRIPrep: A robust preprocessing pipeline for functional MRI',
    source: 'Nature Methods',
    volume: '16',
    issue: '1',
    pages: '111–116',
    doi: '10.1038/s41592-018-0235-4',
  },
  friston1994: {
    authors: 'Friston, K. J., Holmes, A. P., Worsley, K. J., Poline, J.-P., Frith, C. D., & Frackowiak, R. S. J.',
    short: 'Friston et al.',
    year: 1994,
    title: 'Statistical parametric maps in functional imaging: A general linear approach',
    source: 'Human Brain Mapping',
    volume: '2',
    issue: '4',
    pages: '189–210',
    doi: '10.1002/hbm.460020402',
  },
  kriegeskorte2009: {
    authors: 'Kriegeskorte, N., Simmons, W. K., Bellgowan, P. S. F., & Baker, C. I.',
    short: 'Kriegeskorte et al.',
    year: 2009,
    title: 'Circular analysis in systems neuroscience: The dangers of double dipping',
    source: 'Nature Neuroscience',
    volume: '12',
    issue: '5',
    pages: '535–540',
    doi: '10.1038/nn.2303',
  },
  logothetis2001: {
    authors: 'Logothetis, N. K., Pauls, J., Augath, M., Trinath, T., & Oeltermann, A.',
    short: 'Logothetis et al.',
    year: 2001,
    title: 'Neurophysiological investigation of the basis of the fMRI signal',
    source: 'Nature',
    volume: '412',
    issue: '6843',
    pages: '150–157',
    doi: '10.1038/35084005',
  },
  ogawa1990: {
    authors: 'Ogawa, S., Lee, T. M., Kay, A. R., & Tank, D. W.',
    short: 'Ogawa et al.',
    year: 1990,
    title: 'Brain magnetic resonance imaging with contrast dependent on blood oxygenation',
    source: 'Proceedings of the National Academy of Sciences',
    volume: '87',
    issue: '24',
    pages: '9868–9872',
    doi: '10.1073/pnas.87.24.9868',
  },
  poldrack2008: {
    authors: 'Poldrack, R. A., Fletcher, P. C., Henson, R. N., Worsley, K. J., Brett, M., & Nichols, T. E.',
    short: 'Poldrack et al.',
    year: 2008,
    title: 'Guidelines for reporting an fMRI study',
    source: 'NeuroImage',
    volume: '40',
    issue: '2',
    pages: '409–414',
    doi: '10.1016/j.neuroimage.2007.11.048',
  },
  power2012: {
    authors: 'Power, J. D., Barnes, K. A., Snyder, A. Z., Schlaggar, B. L., & Petersen, S. E.',
    short: 'Power et al.',
    year: 2012,
    title: 'Spurious but systematic correlations in functional connectivity MRI networks arise from subject motion',
    source: 'NeuroImage',
    volume: '59',
    issue: '3',
    pages: '2142–2154',
    doi: '10.1016/j.neuroimage.2011.10.018',
  },
};

export function getReference(id: string): Reference {
  const r = references[id];
  if (!r) throw new Error(`Unknown reference "${id}" (add it to src/data/references.ts)`);
  return r;
}
