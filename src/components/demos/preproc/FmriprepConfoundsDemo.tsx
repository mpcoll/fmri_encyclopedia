/** fMRIPrep confound picker: choose confound groups as Nilearn names them, see the number of regressors and the matching load_confounds code. */
import { useState } from 'react';
import { Checkbox, Segmented, Slider, fmt } from '../ui';

type Model = 'none' | 'basic' | 'derivatives' | 'power2' | 'full';
type CompCor = 'none' | 'anat_combined' | 'anat_separated' | 'temporal';
type Aroma = 'none' | 'full' | 'basic';

interface Config {
  highPass: boolean;
  motion: Model;
  wmCsf: Model;
  gs: Model;
  compcor: CompCor;
  nComp: 'all' | 5;
  aroma: Aroma;
  scrub: boolean;
  fd: number;
  dvars: number;
}

const PER = { none: 0, basic: 1, derivatives: 2, power2: 2, full: 4 } as const;
const MODEL_OPTS: { value: Model; label: string }[] = [
  { value: 'none', label: 'off' },
  { value: 'basic', label: 'basic' },
  { value: 'derivatives', label: '+ deriv.' },
  { value: 'power2', label: '+ squares' },
  { value: 'full', label: 'full' },
];

const PRESETS: Record<string, Partial<Config>> = {
  simple: { highPass: true, motion: 'full', wmCsf: 'basic', compcor: 'none', aroma: 'none', scrub: false },
  scrubbing: { highPass: true, motion: 'full', wmCsf: 'full', compcor: 'none', aroma: 'none', scrub: true, fd: 0.5, dvars: 1.5 },
  compcor: { highPass: true, motion: 'full', wmCsf: 'none', compcor: 'anat_combined', nComp: 'all', aroma: 'none', scrub: false },
  ica_aroma: { highPass: true, motion: 'none', wmCsf: 'basic', compcor: 'none', aroma: 'full', scrub: false },
};

function matchPreset(c: Config): string | null {
  for (const [name, p] of Object.entries(PRESETS)) {
    if (Object.entries(p).every(([k, v]) => c[k as keyof Config] === v)) return name;
  }
  return null;
}

const DEFAULT: Config = { highPass: true, motion: 'full', wmCsf: 'basic', gs: 'none', compcor: 'none', nComp: 'all', aroma: 'none', scrub: false, fd: 0.5, dvars: 1.5 };

export default function FmriprepConfoundsDemo() {
  const [c, setC] = useState<Config>(DEFAULT);
  const [tr, setTr] = useState(2);
  const [nVol, setNVol] = useState(300);
  const set = <K extends keyof Config>(k: K, v: Config[K]) => setC((o) => ({ ...o, [k]: v }));

  const nCos = c.highPass ? Math.max(0, Math.floor((2 * nVol * tr) / 128) - 1) : 0;
  const nMotion = 6 * PER[c.motion];
  const nWm = 2 * PER[c.wmCsf];
  const nGs = PER[c.gs];
  const nComp = c.compcor === 'none' ? 0 : c.nComp === 'all' ? null : c.compcor === 'anat_separated' ? 10 : 5;
  const fixedCount = nCos + nMotion + nWm + nGs + (nComp ?? 0);
  const variable: string[] = [];
  if (nComp === null) variable.push('CompCor components (as many as explain 50 % of the variance)');
  if (c.aroma === 'basic') variable.push('one per AROMA noise component');
  if (c.scrub) variable.push('censored volumes');

  const strategy: string[] = [];
  if (c.highPass) strategy.push('high_pass');
  if (c.motion !== 'none') strategy.push('motion');
  if (c.wmCsf !== 'none') strategy.push('wm_csf');
  if (c.gs !== 'none') strategy.push('global_signal');
  if (c.compcor !== 'none') strategy.push('compcor');
  if (c.aroma !== 'none') strategy.push('ica_aroma');
  if (c.scrub) strategy.push('scrub');

  const preset = matchPreset(c);
  const img =
    c.aroma === 'full'
      ? 'sub-01_task-rest_space-MNI152NLin6Asym_desc-smoothAROMAnonaggr_bold.nii.gz'
      : 'sub-01_task-rest_space-MNI152NLin2009cAsym_desc-preproc_bold.nii.gz';
  const args: string[] = [];
  if (preset) {
    args.push(`denoise_strategy="${preset}"`);
    if (c.gs !== 'none') args.push(`global_signal="${c.gs}"`);
  } else {
    args.push(`strategy=(${strategy.map((s) => `"${s}"`).join(', ')}${strategy.length === 1 ? ',' : ''})`);
    if (c.motion !== 'none') args.push(`motion="${c.motion}"`);
    if (c.wmCsf !== 'none') args.push(`wm_csf="${c.wmCsf}"`);
    if (c.gs !== 'none') args.push(`global_signal="${c.gs}"`);
    if (c.compcor !== 'none') args.push(`compcor="${c.compcor}"`, `n_compcor=${c.nComp === 'all' ? '"all"' : c.nComp}`);
    if (c.aroma !== 'none') args.push(`ica_aroma="${c.aroma}"`);
    if (c.scrub) args.push('scrub=5', `fd_threshold=${c.fd}`, `std_dvars_threshold=${c.dvars}`);
  }
  const fn = preset ? 'load_confounds_strategy' : 'load_confounds';
  const code = [
    `from nilearn.interfaces.fmriprep import ${fn}`,
    'from nilearn.maskers import NiftiLabelsMasker',
    '',
    `img = "${img}"`,
    `confounds, sample_mask = ${fn}(`,
    `    img,`,
    ...args.map((a) => `    ${a},`),
    ')',
    `print(confounds.shape, "kept volumes:", "all" if sample_mask is None else len(sample_mask))`,
    '',
    '# Pass both to the masker (or to FirstLevelModel.fit) so that regression and censoring happen together',
    'masker = NiftiLabelsMasker(labels_img=atlas_img, standardize="zscore_sample")',
    'roi_ts = masker.fit_transform(img, confounds=confounds, sample_mask=sample_mask)',
  ].join('\n');

  const warnings: string[] = [];
  if (c.compcor !== 'none' && !c.highPass) warnings.push('CompCor components were computed on high-pass filtered data: include the cosine regressors (Nilearn refuses compcor without high_pass).');
  if (c.aroma === 'full') warnings.push('ica_aroma="full" needs the non-aggressively denoised image (desc-smoothAROMAnonaggr), which is already smoothed; recent fMRIPrep versions no longer run ICA-AROMA themselves.');
  if (c.aroma !== 'none' && c.motion !== 'none') warnings.push('AROMA already removes motion components; adding motion parameters on top removes more signal for little gain.');
  if (c.gs !== 'none') warnings.push('Global signal regression changes what correlations mean (negative values appear by construction); report it and consider showing results without it.');
  if (c.scrub) warnings.push('Censoring shortens runs by different amounts per participant: record the number of volumes kept and set an exclusion rule in advance.');
  if (fixedCount > nVol / 4) warnings.push(`${fixedCount} regressors for ${nVol} volumes: a large share of the degrees of freedom.`);
  if (strategy.length === 0) warnings.push('No confounds selected.');

  return (
    <div>
      <div className="demo-row">
        <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <Segmented label="Motion parameters" options={MODEL_OPTS} value={c.motion} onChange={(v) => set('motion', v)} />
          <Segmented label="White matter and CSF means" options={MODEL_OPTS} value={c.wmCsf} onChange={(v) => set('wmCsf', v)} />
          <Segmented label="Global signal" options={MODEL_OPTS} value={c.gs} onChange={(v) => set('gs', v)} />
          <Segmented
            label="CompCor"
            options={[
              { value: 'none', label: 'off' },
              { value: 'anat_combined', label: 'aCompCor' },
              { value: 'anat_separated', label: 'aCompCor, WM + CSF separately' },
              { value: 'temporal', label: 'tCompCor' },
            ]}
            value={c.compcor}
            onChange={(v) => set('compcor', v)}
          />
          {c.compcor !== 'none' && (
            <Segmented
              label="CompCor components"
              options={[
                { value: 'all', label: '50 % variance (fMRIPrep set)' },
                { value: '5', label: '5 per mask' },
              ]}
              value={String(c.nComp) as 'all' | '5'}
              onChange={(v) => set('nComp', v === 'all' ? 'all' : 5)}
            />
          )}
          <Segmented
            label="ICA-AROMA"
            options={[
              { value: 'none', label: 'off' },
              { value: 'full', label: 'denoised image' },
              { value: 'basic', label: 'noise components as regressors' },
            ]}
            value={c.aroma}
            onChange={(v) => set('aroma', v)}
          />
        </div>
        <div className="demo-controls" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <Checkbox label="High-pass (cosine regressors, 128 s)" checked={c.highPass} onChange={(v) => set('highPass', v)} />
          <Checkbox label="Scrubbing (censor high-motion volumes)" checked={c.scrub} onChange={(v) => set('scrub', v)} />
          {c.scrub && (
            <>
              <Slider label="FD threshold" unit="mm" min={0.1} max={1} step={0.1} value={c.fd} onChange={(v) => set('fd', v)} format={(v) => fmt(v, 1)} />
              <Slider label="Standardized DVARS threshold" min={1} max={3} step={0.5} value={c.dvars} onChange={(v) => set('dvars', v)} format={(v) => fmt(v, 1)} />
            </>
          )}
          <Slider label="TR" unit="s" min={0.5} max={3} step={0.1} value={tr} onChange={setTr} format={(v) => fmt(v, 1)} />
          <Slider label="Volumes" min={100} max={1200} step={50} value={nVol} onChange={setNVol} />
          <button type="button" className="demo-button" style={{ alignSelf: 'flex-start' }} onClick={() => setC(DEFAULT)}>
            Reset to the &quot;simple&quot; strategy
          </button>
        </div>
      </div>
      <div className="demo-readout">
        <span>
          regressors <b>{fixedCount}</b>
          {variable.length ? ` + ${variable.join(' + ')}` : ''}
        </span>
        <span>
          cosine terms <b>{nCos}</b>
        </span>
        <span>
          Nilearn preset <b>{preset ?? 'none (custom)'}</b>
        </span>
      </div>
      <pre
        tabIndex={0}
        aria-label="Generated Nilearn code"
        style={{ fontSize: '0.78rem', overflowX: 'auto', background: 'var(--bg-soft, transparent)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.6rem' }}>
        <code>{code}</code>
      </pre>
      {warnings.length > 0 && (
        <ul className="demo-note" style={{ paddingLeft: '1.1rem' }}>
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <p className="demo-note">
        Column names follow fMRIPrep&apos;s confounds file and parameter names follow Nilearn&apos;s load_confounds (version 0.13 or later, whose
        scrubbing defaults are FD 0.5 mm and standardized DVARS 1.5). The number of cosine terms is ⌊2 × duration / 128 s⌋ − 1 (the constant term is left out).
      </p>
    </div>
  );
}
