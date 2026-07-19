import { useEffect, useRef, useState } from 'react';
import { X, Ban, AlertCircle, AlertTriangle, Info, ChevronUp } from 'lucide-react';
import { useUi, type PanelTab } from '../../stores/uiStore';
import { useConsole } from '../../stores/consoleStore';
import { TerminalView } from './TerminalView';
import { openFile } from '../../app/actions';
import { ErrorBoundary } from '../common/ErrorBoundary';

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'terminal', label: 'Terminal' },
  { id: 'problems', label: 'Problems' },
  { id: 'output', label: 'Output' },
  { id: 'debug', label: 'Debug Console' },
];

export function BottomPanel() {
  const activeTab = useUi((s) => s.activePanelTab);
  const setActiveTab = useUi((s) => s.setActivePanelTab);
  const setPanelVisible = useUi((s) => s.setPanelVisible);
  const problems = useConsole((s) => s.problems);
  const debugCount = useConsole((s) => s.debugEntries.length);

  return (
    <div className="bottom-panel" role="region" aria-label="Panel">
      <div className="panel-tabbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`panel-tab${activeTab === t.id ? ' active' : ''}`}
            aria-pressed={activeTab === t.id}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
            {t.id === 'problems' && problems.length > 0 && <span className="badge">{problems.length}</span>}
            {t.id === 'debug' && debugCount > 0 && <span className="badge badge-muted">{debugCount}</span>}
          </button>
        ))}
        <div className="panel-tabbar-actions">
          <button type="button" className="icon-btn" title="Hide panel" aria-label="Hide panel"
            onClick={() => setPanelVisible(false)}>
            <X size={14} />
          </button>
        </div>
      </div>
      <div className="panel-content">
        <ErrorBoundary label="the panel">
          {activeTab === 'terminal' && <TerminalView />}
          {activeTab === 'problems' && <ProblemsView />}
          {activeTab === 'output' && <OutputView />}
          {activeTab === 'debug' && <DebugConsoleView />}
        </ErrorBoundary>
      </div>
    </div>
  );
}

export function CollapsedPanelBar() {
  const problems = useConsole((s) => s.problems);
  return (
    <button
      type="button"
      className="collapsed-panel-bar"
      title="Show panel"
      onClick={() => useUi.getState().setPanelVisible(true)}
    >
      <ChevronUp size={13} aria-hidden />
      <span>Panel</span>
      {problems.length > 0 && <span className="badge">{problems.length}</span>}
    </button>
  );
}

function ProblemsView() {
  const problems = useConsole((s) => s.problems);
  if (problems.length === 0) {
    return <div className="panel-empty">No problems detected in open files.</div>;
  }
  return (
    <div className="problems-list" role="list">
      {problems.map((p, i) => (
        <button
          key={i}
          type="button"
          role="listitem"
          className="problem-row"
          title={`${p.path}:${p.line}:${p.column}`}
          onClick={() => {
            if (p.fileId) openFile(p.fileId, { line: p.line, column: p.column });
          }}
        >
          {p.severity === 'error' ? (
            <AlertCircle size={14} className="sev-error" aria-label="Error" />
          ) : p.severity === 'warning' ? (
            <AlertTriangle size={14} className="sev-warning" aria-label="Warning" />
          ) : (
            <Info size={14} className="sev-info" aria-label="Info" />
          )}
          <span className="problem-message">{p.message}</span>
          <span className="problem-loc">{p.path} [{p.line}:{p.column}]</span>
        </button>
      ))}
    </div>
  );
}

function OutputView() {
  const entries = useConsole((s) => s.outputEntries);
  const clear = useConsole((s) => s.clearOutput);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries.length]);
  return (
    <div className="console-view">
      <div className="console-toolbar">
        <span className="muted">IDE operations log</span>
        <button type="button" className="icon-btn" title="Clear output" aria-label="Clear output" onClick={clear}>
          <Ban size={13} />
        </button>
      </div>
      <div className="console-scroll">
        {entries.length === 0 && <div className="panel-empty">No output yet.</div>}
        {entries.map((e) => (
          <div key={e.id} className="console-line">
            <span className="console-time">{new Date(e.timestamp).toLocaleTimeString()}</span>
            <span>{e.text}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}

function DebugConsoleView() {
  const entries = useConsole((s) => s.debugEntries);
  const clear = useConsole((s) => s.clearDebug);
  const [filter, setFilter] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries.length]);
  const filtered = filter
    ? entries.filter((e) => e.text.toLowerCase().includes(filter.toLowerCase()))
    : entries;
  return (
    <div className="console-view">
      <div className="console-toolbar">
        <span className="muted">Console messages from the preview runtime</span>
        <input
          type="text"
          className="text-input console-filter"
          placeholder="Filter"
          aria-label="Filter console messages"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button type="button" className="icon-btn" title="Clear console" aria-label="Clear console" onClick={clear}>
          <Ban size={13} />
        </button>
      </div>
      <div className="console-scroll">
        {filtered.length === 0 && (
          <div className="panel-empty">
            {entries.length === 0
              ? 'Nothing logged yet. Run the project — console.log / errors from the preview appear here.'
              : 'No messages match the filter.'}
          </div>
        )}
        {filtered.map((e) => (
          <div key={e.id} className={`console-line level-${e.level}`}>
            <span className="console-time">{new Date(e.timestamp).toLocaleTimeString()}</span>
            <span className="console-text">{e.text}</span>
            {e.source && <span className="console-source">{e.source}</span>}
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}
