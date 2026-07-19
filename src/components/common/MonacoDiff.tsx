import { useEffect, useRef } from 'react';
import type { editor as MonacoEditorNs } from 'monaco-editor';
import { initMonaco, monaco } from '../../services/monacoSetup';

interface Props {
  original: string;
  modified: string;
  language: string;
  theme: string;
  renderSideBySide?: boolean;
  fontSize?: number;
  fontFamily?: string;
  lineNumbers?: boolean;
  height?: string;
}

/**
 * Read-only diff viewer built directly on the Monaco API so models are
 * disposed in the correct order on unmount (setModel(null) → editor →
 * models), avoiding the DiffEditorWidget disposal race.
 */
export function MonacoDiff({
  original, modified, language, theme,
  renderSideBySide = true, fontSize = 12, fontFamily, lineNumbers = true, height,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<MonacoEditorNs.IStandaloneDiffEditor | null>(null);

  useEffect(() => {
    initMonaco();
    const container = containerRef.current;
    if (!container) return;
    const editor = monaco.editor.createDiffEditor(container, {
      readOnly: true,
      renderSideBySide,
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize,
      ...(fontFamily ? { fontFamily } : {}),
      lineNumbers: lineNumbers ? 'on' : 'off',
      scrollBeyondLastLine: false,
      renderOverviewRuler: false,
      contextmenu: false,
    });
    const originalModel = monaco.editor.createModel(original, language);
    const modifiedModel = monaco.editor.createModel(modified, language);
    editor.setModel({ original: originalModel, modified: modifiedModel });
    editorRef.current = editor;
    return () => {
      editorRef.current = null;
      editor.setModel(null);
      editor.dispose();
      originalModel.dispose();
      modifiedModel.dispose();
    };
  }, [original, modified, language, renderSideBySide, fontSize, fontFamily, lineNumbers]);

  useEffect(() => {
    monaco.editor.setTheme(theme);
  }, [theme]);

  return <div ref={containerRef} className="monaco-diff-host" style={{ height: height ?? '100%', width: '100%' }} />;
}
