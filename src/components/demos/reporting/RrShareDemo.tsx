/**
 * What can other people do with a study? Tick what is shared alongside the paper and see which kinds of reuse
 * become possible, and what each one is missing.
 */
import { useState } from 'react';
import { Checkbox } from '../ui';

type Item = 'peaks' | 'maps' | 'deriv' | 'raw' | 'code' | 'prereg';
const ITEMS: { id: Item; label: string }[] = [
  { id: 'peaks', label: 'Peak table (coordinates, statistics)' },
  { id: 'maps', label: 'Unthresholded group maps (e.g. NeuroVault)' },
  { id: 'deriv', label: 'Preprocessed data (derivatives)' },
  { id: 'raw', label: 'Raw data in BIDS (e.g. OpenNeuro)' },
  { id: 'code', label: 'Analysis code' },
  { id: 'prereg', label: 'Pre-registration or registered report' },
];

/** Each reuse is possible if any one of its alternatives is fully shared. */
const REUSES: { label: string; any: Item[][]; note: string }[] = [
  {
    label: 'Include it in a coordinate-based meta-analysis',
    any: [['peaks'], ['maps'], ['deriv'], ['raw']],
    note: 'peaks, or anything peaks can be recomputed from',
  },
  {
    label: 'Include it in an image-based meta-analysis',
    any: [['maps'], ['deriv', 'code'], ['raw', 'code']],
    note: 'the unthresholded maps, or the data and code to remake them',
  },
  {
    label: 'See effects below the threshold and their true extent',
    any: [['maps'], ['deriv', 'code'], ['raw', 'code']],
    note: 'unthresholded maps',
  },
  {
    label: 'Reproduce the reported numbers',
    any: [
      ['raw', 'code'],
      ['deriv', 'code'],
    ],
    note: 'data and the exact code',
  },
  { label: 'Ask a new question of the same data', any: [['deriv'], ['raw']], note: 'participant-level data' },
  { label: 'Rerun with different preprocessing', any: [['raw']], note: 'raw data' },
  { label: 'Pool participants with other datasets (mega-analysis)', any: [['raw'], ['deriv']], note: 'participant-level data' },
  {
    label: 'Tell planned analyses from exploratory ones',
    any: [['prereg']],
    note: 'a time-stamped plan written before the data were seen',
  },
];

const PRESETS: { label: string; set: Item[] }[] = [
  { label: 'Paper with a peak table', set: ['peaks'] },
  { label: 'ds000228 as on OpenNeuro', set: ['raw', 'deriv'] },
  { label: 'Everything', set: ITEMS.map((i) => i.id) },
];

export default function RrShareDemo() {
  const [shared, setShared] = useState<Set<Item>>(new Set(['peaks']));
  const toggle = (id: Item, on: boolean) =>
    setShared((old) => {
      const s = new Set(old);
      if (on) s.add(id);
      else s.delete(id);
      return s;
    });
  const ok = REUSES.map((r) => r.any.some((alt) => alt.every((i) => shared.has(i))));
  const nOk = ok.filter(Boolean).length;

  return (
    <div>
      <div className="demo-controls">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="demo-button" onClick={() => setShared(new Set(p.set))}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="demo-row">
        <div>
          <p className="demo-panel-title">Shared with the paper</p>
          {ITEMS.map((it) => (
            <div key={it.id}>
              <Checkbox label={it.label} checked={shared.has(it.id)} onChange={(v) => toggle(it.id, v)} />
            </div>
          ))}
        </div>
        <div>
          <p className="demo-panel-title">
            Possible reuses: <span data-claim="n-ok">{nOk}</span> of {REUSES.length}
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.85rem' }}>
            {REUSES.map((r, i) => (
              <li key={r.label} style={{ margin: '0 0 0.35rem', color: ok[i] ? 'var(--text)' : 'var(--text-muted)' }}>
                <span
                  aria-hidden="true"
                  style={{ color: ok[i] ? 'var(--accent)' : 'var(--c-pitfall)', fontWeight: 700, marginRight: '0.35rem' }}
                >
                  {ok[i] ? '✓' : '✗'}
                </span>
                {r.label}
                {!ok[i] && <span style={{ fontSize: '0.78rem' }}> (needs {r.note})</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
