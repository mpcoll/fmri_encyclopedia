/** BIDS filename builder: entities, their order, the folder structure, and the sidecar metadata each file type needs. */
import { useState } from 'react';
import { Segmented } from '../ui';

type Datatype = 'anat' | 'func' | 'fmap';
const SUFFIXES: Record<Datatype, { value: string; label: string }[]> = {
  anat: [
    { value: 'T1w', label: 'T1w' },
    { value: 'T2w', label: 'T2w' },
    { value: 'MP2RAGE', label: 'MP2RAGE' },
  ],
  func: [
    { value: 'bold', label: 'bold' },
    { value: 'sbref', label: 'sbref' },
    { value: 'events', label: 'events' },
    { value: 'physio', label: 'physio' },
  ],
  fmap: [
    { value: 'epi', label: 'epi (blip pair)' },
    { value: 'phasediff', label: 'phasediff' },
    { value: 'magnitude1', label: 'magnitude1' },
  ],
};

function TextField(props: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean }) {
  return (
    <label className="demo-slider" style={{ opacity: props.disabled ? 0.45 : 1 }}>
      <span style={{ fontWeight: 600 }}>{props.label}</span>
      <input
        type="text"
        value={props.value}
        placeholder={props.placeholder}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.value)}
        style={{ width: '100%', padding: '0.3rem 0.45rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-elev)', color: 'var(--text)', fontFamily: 'var(--font-mono)' }}
      />
    </label>
  );
}

export default function BidsBuilderDemo() {
  const [datatype, setDatatype] = useState<Datatype>('func');
  const [suffix, setSuffix] = useState('bold');
  const [sub, setSub] = useState('01');
  const [ses, setSes] = useState('');
  const [task, setTask] = useState('faces');
  const [acq, setAcq] = useState('');
  const [dir, setDir] = useState('AP');
  const [run, setRun] = useState('1');
  const [echo, setEcho] = useState('');
  const [inv, setInv] = useState('1');

  const changeType = (d: Datatype) => {
    setDatatype(d);
    setSuffix(SUFFIXES[d][0].value);
  };
  const usesTask = datatype === 'func';
  const usesDir = datatype === 'fmap' && suffix === 'epi';
  const usesEcho = datatype === 'func' && (suffix === 'bold' || suffix === 'sbref');
  const usesInv = suffix === 'MP2RAGE';

  const problems: string[] = [];
  const label = (name: string, v: string) => {
    if (v && !/^[a-zA-Z0-9]+$/.test(v)) problems.push(`"${name}" must contain only letters and digits (no "_", "-" or spaces): "${v}"`);
  };
  label('sub', sub);
  label('ses', ses);
  label('task', task);
  label('acq', acq);
  label('dir', dir);
  if (!sub) problems.push('Every file needs a subject label (sub-).');
  if (usesTask && !task) problems.push('Functional files need a task label (task-).');
  if (usesDir && !dir) problems.push('Reverse phase-encoding field maps need a direction label (dir-), e.g. AP and PA.');
  for (const [n, v] of [['run', run], ['echo', echo], ['inv', inv]] as const) {
    if (v && !/^[0-9]+$/.test(v)) problems.push(`"${n}" must be a non-negative integer: "${v}"`);
  }
  if (usesInv && !inv) problems.push('MP2RAGE images need an inversion index (inv-1, inv-2).');

  // Entity order follows the BIDS specification: sub, ses, task, acq, dir, run, echo, inv.
  const parts = [`sub-${sub}`];
  if (ses) parts.push(`ses-${ses}`);
  if (usesTask && task) parts.push(`task-${task}`);
  if (acq) parts.push(`acq-${acq}`);
  if (usesDir && dir) parts.push(`dir-${dir}`);
  if (run) parts.push(`run-${run}`);
  if (usesEcho && echo) parts.push(`echo-${echo}`);
  if (usesInv && inv) parts.push(`inv-${inv}`, 'part-mag');
  const ext = suffix === 'events' ? '.tsv' : suffix === 'physio' ? '.tsv.gz' : '.nii.gz';
  const stem = `${parts.join('_')}_${suffix}`;
  const folder = [`sub-${sub}`, ses ? `ses-${ses}` : null, datatype].filter(Boolean).join('/');
  const companions = ext === '.nii.gz' || suffix === 'physio' ? [`${stem}.json`] : [];
  if (suffix === 'bold') companions.push(`${parts.join('_').replace(/_echo-\d+/, '')}_events.tsv`);

  const sidecar: Record<string, unknown> =
    suffix === 'bold' || suffix === 'sbref'
      ? { TaskName: task || '…', RepetitionTime: 1.5, EchoTime: echo ? 0.013 + 0.018 * (Number(echo) - 1) : 0.03, SliceTiming: [0, 0.75, 0.1, '…'], PhaseEncodingDirection: 'j-', TotalReadoutTime: 0.0385, MultibandAccelerationFactor: 3 }
      : suffix === 'events'
        ? { _columns: 'onset  duration  trial_type  response_time', _example: '12.0  1.0  face  0.61' }
        : suffix === 'physio'
          ? { SamplingFrequency: 400, StartTime: -5.0, Columns: ['cardiac', 'respiratory', 'trigger'] }
          : suffix === 'epi'
            ? { PhaseEncodingDirection: dir === 'PA' ? 'j' : 'j-', TotalReadoutTime: 0.0385, B0FieldIdentifier: 'pepolar1', IntendedFor: [`bids::${folder.replace('fmap', 'func')}/…_bold.nii.gz`] }
            : suffix === 'phasediff'
              ? { EchoTime1: 0.00492, EchoTime2: 0.00738, B0FieldIdentifier: 'phasediff1' }
              : suffix === 'MP2RAGE'
                ? { InversionTime: inv === '2' ? 2.5 : 0.7, RepetitionTimePreparation: 5.0, FlipAngle: inv === '2' ? 5 : 4, MagneticFieldStrength: 3 }
                : { RepetitionTime: 2.3, InversionTime: 0.9, FlipAngle: 8, MagneticFieldStrength: 3 };

  return (
    <div>
      <div className="demo-controls">
        <Segmented
          label="Data type (folder)"
          options={[
            { value: 'anat', label: 'anat' },
            { value: 'func', label: 'func' },
            { value: 'fmap', label: 'fmap' },
          ]}
          value={datatype}
          onChange={changeType}
        />
        <Segmented label="Suffix" options={SUFFIXES[datatype]} value={suffix} onChange={setSuffix} />
      </div>
      <div className="demo-row three">
        <TextField label="sub (subject)" value={sub} onChange={setSub} />
        <TextField label="ses (session, optional)" value={ses} onChange={setSes} placeholder="e.g. pre" />
        <TextField label="task" value={task} onChange={setTask} disabled={!usesTask} />
        <TextField label="acq (optional)" value={acq} onChange={setAcq} placeholder="e.g. mb3" />
        <TextField label="dir (phase encoding)" value={dir} onChange={setDir} disabled={!usesDir} />
        <TextField label="run (optional)" value={run} onChange={setRun} />
        <TextField label="echo (multi-echo)" value={echo} onChange={setEcho} disabled={!usesEcho} placeholder="1, 2, 3…" />
        <TextField label="inv (MP2RAGE)" value={inv} onChange={setInv} disabled={!usesInv} />
      </div>
      <pre className="bids-tree" aria-label="Resulting files">
        {`${folder}/\n  ${stem}${ext}${companions.map((c) => `\n  ${c}`).join('')}`}
      </pre>
      {problems.length > 0 ? (
        <ul className="bids-problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p className="demo-note" style={{ color: 'var(--c-decide)' }}>
          Valid name: entities in the required order, labels alphanumeric, indices numeric.
        </p>
      )}
      <pre className="bids-tree" aria-label="Example sidecar metadata">
        {suffix === 'events'
          ? `${String(sidecar._columns)}\n${String(sidecar._example)}`
          : JSON.stringify(sidecar, null, 2)
              .replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner: string) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`)
              .replace(/"…"/g, '…')}
      </pre>
      <p className="demo-note">
        {suffix === 'events'
          ? 'An events file: one row per event, with onsets and durations in seconds from the first volume of the run.'
          : 'Example sidecar fields (values illustrative). dcm2niix writes most acquisition fields automatically; TaskName, IntendedFor or B0FieldIdentifier, and events files are added by the user or a tool such as HeuDiConv.'}{' '}
        Entities shown: sub, ses, task, acq, dir, run, echo, inv; the specification defines more (ce, rec, part, …).
      </p>
    </div>
  );
}
