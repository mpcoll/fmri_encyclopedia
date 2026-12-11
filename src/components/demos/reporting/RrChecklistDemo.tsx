/**
 * A methods-reporting checklist that writes its own draft: fill in the items (or prefill what this site's own
 * ds000228 analyses can state) and watch the methods text fill in, with every missing item left as a visible
 * [placeholder] and listed with what a reader cannot do without it.
 */
import { useState } from 'react';
import { CHECKLIST, SECTIONS, SITE_EXAMPLE, completeness, methodsParagraph } from '../../../lib/fmri/reporting-checklist';

export default function RrChecklistDemo() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string>(SECTIONS[0]);
  const c = completeness(values);
  const paras = methodsParagraph(values);
  const missing = CHECKLIST.filter((it) => !(values[it.id] ?? '').trim());
  const set = (id: string, v: string) => setValues((old) => ({ ...old, [id]: v }));

  return (
    <div>
      <div className="demo-controls">
        <button type="button" className="demo-button" onClick={() => setValues({ ...SITE_EXAMPLE })}>
          Prefill from this site’s ds000228 analysis
        </button>
        <button type="button" className="demo-button" onClick={() => setValues({})}>
          Clear
        </button>
      </div>
      <div className="demo-readout">
        <span>
          items reported <b data-claim="done">{c.done}</b> of <b data-claim="total">{c.total}</b>
        </span>
        {SECTIONS.map((sec) => (
          <span key={sec}>
            {sec}{' '}
            <b data-claim={`sec-${sec}`}>
              {c.bySection[sec][0]}/{c.bySection[sec][1]}
            </b>
          </span>
        ))}
      </div>
      <div className="demo-row">
        <div>
          <p className="demo-panel-title">Checklist</p>
          {SECTIONS.map((sec) => (
            <details key={sec} open={open === sec} onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && setOpen(sec)}>
              <summary style={{ cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600, margin: '0.35rem 0' }}>
                {sec} ({c.bySection[sec][0]}/{c.bySection[sec][1]})
              </summary>
              {CHECKLIST.filter((it) => it.section === sec).map((it) => (
                <label key={it.id} style={{ display: 'block', fontSize: '0.82rem', margin: '0 0 0.45rem' }}>
                  {it.label}
                  <input
                    type="text"
                    value={values[it.id] ?? ''}
                    placeholder={it.placeholder}
                    onChange={(e) => set(it.id, e.target.value)}
                    style={{
                      display: 'block',
                      width: '100%',
                      boxSizing: 'border-box',
                      marginTop: '0.15rem',
                      padding: '0.25rem 0.4rem',
                      font: 'inherit',
                      border: '1px solid var(--border)',
                      borderRadius: 4,
                      background: 'var(--bg)',
                      color: 'var(--text)',
                    }}
                  />
                </label>
              ))}
            </details>
          ))}
        </div>
        <div>
          <p className="demo-panel-title">Draft methods text</p>
          <div data-claim="draft" style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
            {paras.map((p) => (
              <p key={p.heading} style={{ margin: '0 0 0.5rem' }}>
                <b>{p.heading}.</b>{' '}
                {p.text.split(/(\[[^\]]+\])/).map((part, i) =>
                  part.startsWith('[') ? (
                    <span key={i} style={{ color: 'var(--c-pitfall)', fontStyle: 'italic' }}>
                      {part}
                    </span>
                  ) : (
                    <span key={i}>{part}</span>
                  ),
                )}
              </p>
            ))}
          </div>
          <p className="demo-panel-title" style={{ marginTop: '0.6rem' }}>
            With these {missing.length} items missing, a reader cannot
          </p>
          <ul style={{ fontSize: '0.8rem', margin: 0, paddingLeft: '1.1rem' }} data-claim="missing">
            {missing.slice(0, 8).map((it) => (
              <li key={it.id}>
                {it.why} <span style={{ color: 'var(--text-muted)' }}>({it.label.split(':')[0].toLowerCase()})</span>
              </li>
            ))}
            {missing.length > 8 && <li style={{ color: 'var(--text-muted)' }}>… and {missing.length - 8} more</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
