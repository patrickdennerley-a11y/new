import { useEffect, useMemo, useRef, useState } from 'react';
import { VirtualTerminal } from '../../services/terminal';
import { activeProject, useWorkspace } from '../../stores/workspaceStore';
import { openFile, runProject, schedulePersist } from '../../app/actions';

interface TermLine {
  text: string;
  kind: 'input' | 'output' | 'error' | 'banner';
}

const BANNER: TermLine[] = [
  { text: 'Forge virtual shell — commands act on the in-browser workspace only.', kind: 'banner' },
  { text: 'This is not a system shell. Type "help" for available commands.', kind: 'banner' },
];

export function TerminalView() {
  const activeProjectId = useWorkspace((s) => s.activeProjectId);
  const [lines, setLines] = useState<TermLine[]>(BANNER);
  const [input, setInput] = useState('');
  const historyRef = useRef<string[]>([]);
  const historyPos = useRef<number>(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const terminal = useMemo(() => {
    return new VirtualTerminal({
      getNodes: () => activeProject()?.nodes ?? {},
      setNodes: (nodes) => {
        useWorkspace.getState().setNodes(nodes);
        schedulePersist();
      },
      openFile: (fileId) => openFile(fileId),
      runProject: () => runProject(),
      projectName: () => activeProject()?.name ?? 'no-project',
    });
    // Recreate (and reset cwd) when the project changes.
  }, [activeProjectId]);

  useEffect(() => {
    setLines(BANNER);
  }, [activeProjectId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  const submit = () => {
    const cmd = input;
    setInput('');
    historyPos.current = -1;
    if (cmd.trim()) {
      historyRef.current = [...historyRef.current.slice(-99), cmd];
    }
    const prompt = terminal.prompt();
    const result = terminal.execute(cmd);
    if (result.clear) {
      setLines([]);
      return;
    }
    setLines((prev) => [
      ...prev.slice(-500),
      { text: `${prompt} ${cmd}`, kind: 'input' },
      ...result.output.map<TermLine>((text) => ({ text, kind: result.isError ? 'error' : 'output' })),
    ]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const h = historyRef.current;
      if (h.length === 0) return;
      if (historyPos.current === -1) historyPos.current = h.length - 1;
      else historyPos.current = Math.max(0, historyPos.current - 1);
      setInput(h[historyPos.current]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const h = historyRef.current;
      if (historyPos.current === -1) return;
      historyPos.current += 1;
      if (historyPos.current >= h.length) {
        historyPos.current = -1;
        setInput('');
      } else {
        setInput(h[historyPos.current]);
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  return (
    <div
      className="terminal-view"
      onClick={(e) => {
        // Focus input unless the user is selecting text.
        if (window.getSelection()?.isCollapsed !== false) {
          (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus();
        }
      }}
    >
      <div className="terminal-scroll" ref={scrollRef}>
        {lines.map((l, i) => (
          <div key={i} className={`terminal-line terminal-line-${l.kind}`}>{l.text}</div>
        ))}
        <div className="terminal-input-row">
          <span className="terminal-prompt">{terminal.prompt()}</span>
          <input
            ref={inputRef}
            type="text"
            className="terminal-input"
            aria-label="Terminal command input"
            value={input}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      </div>
    </div>
  );
}
