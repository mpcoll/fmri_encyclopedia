/**
 * Which tool does which step: the analysis steps the site covers, the module of each main package that does the
 * step, specialized tools, and the pages that explain the step. Filter by stage, by package or by words.
 * Data: src/data/toolboxes.ts.
 */
import { useMemo, useState } from 'react';
import { STAGES, STEPS, TOOLS, type StageId, type ToolId } from '../../../data/toolboxes';
import { matchesQuery, topicTitle } from './rfFilter';
import './reference.css';

const BASE = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
const href = (id: string) => `${BASE}/${id}/`;

export default function RtToolMatrix() {
  const [stage, setStage] = useState<StageId | 'all'>('all');
  const [tool, setTool] = useState<ToolId | 'any'>('any');
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () =>
      STEPS.filter(
        (s) =>
          (stage === 'all' || s.stage === stage) &&
          (tool === 'any' || Boolean(s.tools[tool])) &&
          matchesQuery(`${s.step} ${Object.values(s.tools).join(' ')} ${s.others ?? ''} ${s.pages.map(topicTitle).join(' ')}`, query),
      ),
    [stage, tool, query],
  );
  const inStage = STEPS.filter((s) => stage === 'all' || s.stage === stage);
  const counts = TOOLS.map((t) => ({ t, n: inStage.filter((s) => s.tools[t.id]).length }));

  return (
    <div className="rt-tools">
      <div className="rf-controls">
        <div className="demo-seg" role="group" aria-label="Stage">
          <button type="button" aria-pressed={stage === 'all'} onClick={() => setStage('all')}>
            All stages
          </button>
          {STAGES.map((g) => (
            <button key={g.id} type="button" aria-pressed={stage === g.id} onClick={() => setStage(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="demo-seg" role="group" aria-label="Package">
          <button type="button" aria-pressed={tool === 'any'} onClick={() => setTool('any')}>
            Any package
          </button>
          {TOOLS.map((t) => (
            <button key={t.id} type="button" aria-pressed={tool === t.id} onClick={() => setTool(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="rf-search"
          placeholder="Search steps, modules, tools…"
          aria-label="Search the steps and tools"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="demo-readout">
        <span>
          steps shown <b data-claim="shown">{shown.length}</b> of <b data-claim="total">{STEPS.length}</b>
        </span>
        <span data-claim="counts">
          {stage === 'all' ? 'all stages' : STAGES.find((g) => g.id === stage)?.label}:{' '}
          {counts.map(({ t, n }, i) => (
            <span key={t.id}>
              {i > 0 && ', '}
              {t.name} <b>{n}</b>
            </span>
          ))}{' '}
          of {inStage.length}
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="demo-note">No step matches. Try fewer words, another stage or any package.</p>
      ) : (
        <div className="rf-scroll">
          <table className="rf-table rt-table">
            <thead>
              <tr>
                <th scope="col">Step (pages)</th>
                {TOOLS.map((t) => (
                  <th key={t.id} scope="col" aria-current={tool === t.id ? 'true' : undefined}>
                    {t.name}
                  </th>
                ))}
                <th scope="col">Other tools</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.step} data-step={s.step}>
                  <th scope="row" className="rf-method">
                    {s.step}
                    {s.pages.map((p) => (
                      <a key={p} className="rf-more" href={href(p)}>
                        {topicTitle(p)}
                      </a>
                    ))}
                  </th>
                  {TOOLS.map((t) => (
                    <td key={t.id} className={s.tools[t.id] ? 'rt-yes' : 'rt-no'}>
                      {s.tools[t.id] ?? '–'}
                    </td>
                  ))}
                  <td>{s.others ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <style>{`
        .rt-tools .demo-seg + .demo-seg { margin-top: 0; }
        .rt-table { min-width: 52rem; }
        .rt-table td.rt-no { color: var(--text-muted); text-align: center; }
        .rt-table th[aria-current='true'] { color: var(--accent); }
      `}</style>
    </div>
  );
}
