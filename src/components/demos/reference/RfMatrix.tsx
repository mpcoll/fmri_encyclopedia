/**
 * Every compare page of the site in one filterable table: one row per method (what it is for, strengths,
 * main risk), grouped by compare page with its bottom line, links to the compare page and the method page,
 * and the page's full table on demand. Data: src/data/comparisons.ts.
 */
import { Fragment, useMemo, useState } from 'react';
import { COMPARE_PAGES } from '../../../data/comparisons';
import { allTopics } from '../../../data/structure';
import { filterMatrix, normalize, topicTitle } from './rfFilter';
import './reference.css';

const BASE = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
const href = (id: string) => `${BASE}/${id}/`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const SECTIONS = ['all', ...Array.from(new Set(COMPARE_PAGES.map((p) => p.id.split('/')[0])))];
const sectionTitle = (id: string) => (id === 'all' ? 'All' : (allTopics.find((t) => t.section.id === id)?.section.short ?? id));

/** Wrap occurrences of the query words in <mark> (case-insensitive). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const norm = normalize(text);
  const hit = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    let i = norm.indexOf(w);
    while (i >= 0) {
      for (let k = i; k < i + w.length; k++) hit[k] = true;
      i = norm.indexOf(w, i + 1);
    }
  }
  // normalize() keeps one character per character for the Latin text used here, so indices line up.
  if (norm.length !== text.length) return <>{text}</>;
  const parts: { s: string; m: boolean }[] = [];
  for (let k = 0; k < text.length; k++) {
    const last = parts[parts.length - 1];
    if (last && last.m === hit[k]) last.s += text[k];
    else parts.push({ s: text[k], m: hit[k] });
  }
  return (
    <>
      {parts.map((p, i) =>
        p.m ? (
          <mark key={i} className="rf-mark">
            {p.s}
          </mark>
        ) : (
          <Fragment key={i}>{p.s}</Fragment>
        ),
      )}
    </>
  );
}

export default function RfMatrix() {
  const [section, setSection] = useState('all');
  const [query, setQuery] = useState('');
  const hits = useMemo(() => filterMatrix(COMPARE_PAGES, section, query), [section, query]);
  const pages = COMPARE_PAGES.filter((p) => hits.some((h) => h.pageId === p.id));

  return (
    <div className="rf-matrix">
      <div className="rf-controls">
        <div className="demo-seg" role="group" aria-label="Section">
          {SECTIONS.map((s) => (
            <button key={s} type="button" aria-pressed={section === s} onClick={() => setSection(s)}>
              {sectionTitle(s)}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="rf-search"
          placeholder="Search methods, uses, risks…"
          aria-label="Search the comparison tables"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="demo-readout">
        <span>
          methods shown <b data-claim="methods">{hits.length}</b>
        </span>
        <span>
          comparisons <b data-claim="pages">{pages.length}</b> of <b data-claim="pages-total">{COMPARE_PAGES.length}</b>
        </span>
      </div>

      {pages.length === 0 && <p className="demo-note">No method matches. Try fewer words, or another section.</p>}

      {pages.map((p) => {
        const rows = hits.filter((h) => h.pageId === p.id);
        return (
          <section key={p.id} className="rf-page" data-page={p.id}>
            <h3 className="rf-page-title">
              <a href={href(p.id)}>{capitalize(topicTitle(p.id).replace(/^Compare: /, ''))}</a>
              <span className="rf-sec">{sectionTitle(p.id.split('/')[0])}</span>
            </h3>
            <p className="rf-bottom">
              <span className="rf-bottom-tag">Bottom line</span> <Highlight text={p.bottomLine} query={query} />
            </p>
            <div className="rf-scroll">
              <table className="rf-table rf-table-sum">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>What it is for</th>
                    <th>Strengths</th>
                    <th>Main risk</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ entry: e, index }) => (
                    <tr key={index}>
                      <td className="rf-method">
                        <Highlight text={e.method} query={query} />
                        {e.page && (
                          <a className="rf-more" href={href(e.page)}>
                            {topicTitle(e.page)}
                          </a>
                        )}
                      </td>
                      <td data-label="What it is for">
                        <Highlight text={e.use} query={query} />
                      </td>
                      <td data-label="Strengths">
                        <Highlight text={e.strengths} query={query} />
                      </td>
                      <td data-label="Main risk">
                        <Highlight text={e.risk} query={query} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="rf-full">
              <summary>Full table from the compare page</summary>
              <div className="rf-scroll">
                <table className="rf-table rf-table-full">
                  <thead>
                    <tr>
                      <th>
                        <span className="visually-hidden">Property</span>
                      </th>
                      {p.table.methods.map((m) => (
                        <th key={m}>{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.table.rows.map((r) => (
                      <tr key={r.criterion}>
                        <th scope="row">{r.criterion}</th>
                        {r.cells.map((c, i) => (
                          <td key={i}>
                            <Highlight text={c} query={query} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        );
      })}
    </div>
  );
}
