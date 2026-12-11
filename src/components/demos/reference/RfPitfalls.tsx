/**
 * The most common reviewer-flagged mistakes, grouped by stage, with a stage filter and a search box.
 * Data: src/data/pitfalls.ts.
 */
import { useMemo, useState } from 'react';
import { PITFALLS, PITFALL_GROUPS, type PitfallGroup } from '../../../data/pitfalls';
import { matchesQuery, topicTitle } from './rfFilter';
import { Highlight } from './RfMatrix';
import './reference.css';

const BASE = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
const href = (id: string) => `${BASE}/${id}/`;

export default function RfPitfalls() {
  const [group, setGroup] = useState<PitfallGroup | 'all'>('all');
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () =>
      PITFALLS.map((p, i) => ({ p, n: i + 1 })).filter(
        ({ p }) =>
          (group === 'all' || p.group === group) && matchesQuery(`${p.title} ${p.why} ${p.pages.map(topicTitle).join(' ')}`, query),
      ),
    [group, query],
  );

  return (
    <div className="rf-pitfalls">
      <div className="rf-controls">
        <div className="demo-seg" role="group" aria-label="Stage">
          <button type="button" aria-pressed={group === 'all'} onClick={() => setGroup('all')}>
            All
          </button>
          {PITFALL_GROUPS.map((g) => (
            <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="rf-search"
          placeholder="Search pitfalls…"
          aria-label="Search the pitfalls"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="demo-readout">
        <span>
          pitfalls shown <b data-claim="shown">{shown.length}</b> of <b data-claim="total">{PITFALLS.length}</b>
        </span>
      </div>
      {shown.length === 0 && <p className="demo-note">No pitfall matches. Try fewer words, or another stage.</p>}
      {PITFALL_GROUPS.map((g) => {
        const items = shown.filter(({ p }) => p.group === g.id);
        if (!items.length) return null;
        return (
          <section key={g.id} className="rf-pgroup" data-group={g.id}>
            <h3 className="rf-page-title">
              {g.label} <span className="rf-sec">{items.length}</span>
            </h3>
            <ol className="rf-plist">
              {items.map(({ p, n }) => (
                <li key={p.title} value={n}>
                  <strong>
                    <Highlight text={p.title} query={query} />.
                  </strong>{' '}
                  <Highlight text={p.why} query={query} />
                  <span className="rf-see">
                    {' '}
                    See{' '}
                    {p.pages.map((id, i) => (
                      <span key={id}>
                        {i > 0 && (i === p.pages.length - 1 ? ' and ' : ', ')}
                        <a href={href(id)}>{topicTitle(id)}</a>
                      </span>
                    ))}
                    .
                  </span>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
