import { useMemo, useState } from 'react';
import { CaseSensitive, WholeWord, Regex, Replace, ReplaceAll, ChevronDown, ChevronRight } from 'lucide-react';
import type { SearchFileResult, SearchOptions } from '../../types';
import { buildSearchRegex, replaceInContent, searchProject } from '../../services/search';
import { useActiveProject } from '../../stores/workspaceStore';
import { useEditor } from '../../stores/editorStore';
import { openFile, saveFile, schedulePersist } from '../../app/actions';
import { toast, confirmDialog } from '../../stores/uiStore';

export function SearchPanel() {
  const project = useActiveProject();
  const buffers = useEditor((s) => s.buffers);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState<SearchOptions>({ caseSensitive: false, wholeWord: false, regex: false });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [showReplace, setShowReplace] = useState(false);

  const results: SearchFileResult[] = useMemo(() => {
    if (!project || query.length === 0) return [];
    return searchProject(project.nodes, query, options, (fileId, saved) => buffers[fileId] ?? saved);
  }, [project, query, options, buffers]);

  const totalMatches = results.reduce((n, r) => n + r.matches.length, 0);
  const regexInvalid = query.length > 0 && buildSearchRegex(query, options) === null;

  const toggleOption = (key: keyof SearchOptions) =>
    setOptions((o) => ({ ...o, [key]: !o[key] }));

  const contentFor = (fileId: string, saved: string) => buffers[fileId] ?? saved;

  const replaceInFile = (fileId: string) => {
    if (!project) return;
    const node = project.nodes[fileId];
    if (!node || node.type !== 'file') return;
    const current = contentFor(fileId, node.content);
    const { content, count } = replaceInContent(current, query, replacement, options);
    if (count === 0) return;
    useEditor.getState().setBuffer(fileId, content);
    saveFile(fileId);
    toast('success', `Replaced ${count} occurrence${count === 1 ? '' : 's'} in ${node.name}.`);
    schedulePersist();
  };

  const replaceAll = async () => {
    if (!project || results.length === 0) return;
    const ok = await confirmDialog({
      title: 'Replace All',
      message: `Replace ${totalMatches} occurrence${totalMatches === 1 ? '' : 's'} across ${results.length} file${results.length === 1 ? '' : 's'}? Files will be saved.`,
      confirmLabel: 'Replace All',
    });
    if (!ok) return;
    let total = 0;
    for (const result of results) {
      const node = project.nodes[result.fileId];
      if (!node || node.type !== 'file') continue;
      const current = contentFor(result.fileId, node.content);
      const { content, count } = replaceInContent(current, query, replacement, options);
      if (count > 0) {
        useEditor.getState().setBuffer(result.fileId, content);
        saveFile(result.fileId);
        total += count;
      }
    }
    toast('success', `Replaced ${total} occurrence${total === 1 ? '' : 's'} across ${results.length} file${results.length === 1 ? '' : 's'}.`);
    schedulePersist();
  };

  if (!project) {
    return <div className="sidebar-empty"><p>No project open.</p></div>;
  }

  return (
    <div className="search-panel">
      <div className="sidebar-header">
        <span className="sidebar-title">Search</span>
      </div>
      <div className="search-inputs">
        <div className="search-input-row">
          <button
            type="button"
            className={`icon-btn expand-replace${showReplace ? ' active' : ''}`}
            title="Toggle replace"
            aria-label="Toggle replace"
            aria-expanded={showReplace}
            onClick={() => setShowReplace((v) => !v)}
          >
            {showReplace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          <div className="search-field-stack">
            <div className="search-field">
              <input
                type="text"
                className="text-input"
                placeholder="Search"
                aria-label="Search query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="search-toggles">
                <button type="button" className={`icon-btn${options.caseSensitive ? ' active' : ''}`}
                  title="Match case" aria-label="Match case" aria-pressed={options.caseSensitive}
                  onClick={() => toggleOption('caseSensitive')}>
                  <CaseSensitive size={14} />
                </button>
                <button type="button" className={`icon-btn${options.wholeWord ? ' active' : ''}`}
                  title="Match whole word" aria-label="Match whole word" aria-pressed={options.wholeWord}
                  onClick={() => toggleOption('wholeWord')}>
                  <WholeWord size={14} />
                </button>
                <button type="button" className={`icon-btn${options.regex ? ' active' : ''}`}
                  title="Use regular expression" aria-label="Use regular expression" aria-pressed={options.regex}
                  onClick={() => toggleOption('regex')}>
                  <Regex size={14} />
                </button>
              </div>
            </div>
            {showReplace && (
              <div className="search-field">
                <input
                  type="text"
                  className="text-input"
                  placeholder="Replace"
                  aria-label="Replacement text"
                  value={replacement}
                  onChange={(e) => setReplacement(e.target.value)}
                />
                <button
                  type="button" className="icon-btn" title="Replace all matches in all files"
                  aria-label="Replace all matches in all files"
                  disabled={totalMatches === 0}
                  onClick={() => void replaceAll()}
                >
                  <ReplaceAll size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
        {regexInvalid && <p className="search-warn" role="alert">Invalid regular expression.</p>}
        {query && !regexInvalid && (
          <p className="search-summary">
            {totalMatches === 0
              ? 'No results found.'
              : `${totalMatches} result${totalMatches === 1 ? '' : 's'} in ${results.length} file${results.length === 1 ? '' : 's'}`}
          </p>
        )}
      </div>

      <div className="search-results">
        {results.map((result) => {
          const isCollapsed = collapsed.has(result.fileId);
          return (
            <div key={result.fileId} className="search-file">
              <div
                className="search-file-header tree-row"
                role="button"
                tabIndex={0}
                onClick={() =>
                  setCollapsed((c) => {
                    const next = new Set(c);
                    if (next.has(result.fileId)) next.delete(result.fileId);
                    else next.add(result.fileId);
                    return next;
                  })
                }
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.click(); }}
              >
                {isCollapsed ? <ChevronRight size={13} aria-hidden /> : <ChevronDown size={13} aria-hidden />}
                <span className="tree-label" title={result.path}>{result.path}</span>
                <span className="badge">{result.matches.length}</span>
                {showReplace && (
                  <button
                    type="button" className="icon-btn" title={`Replace all in ${result.path}`}
                    aria-label={`Replace all in ${result.path}`}
                    onClick={(e) => { e.stopPropagation(); replaceInFile(result.fileId); }}
                  >
                    <Replace size={13} />
                  </button>
                )}
              </div>
              {!isCollapsed &&
                result.matches.slice(0, 100).map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    className="search-match"
                    title={`${result.path}:${m.line}:${m.column}`}
                    onClick={() => openFile(result.fileId, { line: m.line, column: m.column })}
                  >
                    <span className="search-line-num">{m.line}</span>
                    <span className="search-line-text">
                      {m.lineText.slice(Math.max(0, m.column - 31), m.column - 1)}
                      <mark>{m.lineText.slice(m.column - 1, m.column - 1 + m.length)}</mark>
                      {m.lineText.slice(m.column - 1 + m.length, m.column - 1 + m.length + 60)}
                    </span>
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
