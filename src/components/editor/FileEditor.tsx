import { useEffect, useMemo, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditorNs } from 'monaco-editor';
import type { FileNode } from '../../types';
import { initMonaco, uriForFile, MONACO_THEMES } from '../../services/monacoSetup';
import { languageForFilename } from '../../services/language';
import { useSettings } from '../../stores/settingsStore';
import { useEditor } from '../../stores/editorStore';
import { useUi } from '../../stores/uiStore';
import { registerEditorBridge } from '../../app/commands';
import { maybeAutoRefreshPreview, saveFile } from '../../app/actions';

initMonaco();

const LARGE_FILE_BYTES = 1_500_000;

interface Props {
  file: FileNode;
  groupId: string;
  isFocusedGroup: boolean;
}

export function FileEditor({ file, groupId, isFocusedGroup }: Props) {
  const settings = useSettings((s) => s.settings);
  const buffers = useEditor((s) => s.buffers);
  const languageOverrides = useEditor((s) => s.languageOverrides);
  const pendingReveal = useEditor((s) => s.pendingReveal);
  const editorRef = useRef<MonacoEditorNs.IStandaloneCodeEditor | null>(null);
  const autoSaveTimer = useRef<number | null>(null);

  const value = buffers[file.id] ?? file.content;
  const isLarge = value.length > LARGE_FILE_BYTES;
  const language = isLarge
    ? 'plaintext'
    : (languageOverrides[file.id] ?? languageForFilename(file.name));

  const options = useMemo<MonacoEditorNs.IStandaloneEditorConstructionOptions>(
    () => ({
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      tabSize: settings.tabSize,
      insertSpaces: true,
      wordWrap: settings.wordWrap ? 'on' : 'off',
      minimap: { enabled: settings.minimap && !isLarge },
      folding: !isLarge,
      matchBrackets: 'always',
      bracketPairColorization: { enabled: true },
      automaticLayout: true,
      scrollBeyondLastLine: false,
      renderWhitespace: 'selection',
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      padding: { top: 6 },
      fixedOverflowWidgets: true,
      readOnly: false,
    }),
    [settings, isLarge],
  );

  const onMount: OnMount = (editorInstance, monacoInstance) => {
    editorRef.current = editorInstance;
    // App-level bindings that Monaco would otherwise swallow while focused.
    editorInstance.addCommand(
      monacoInstance.KeyMod.chord(
        monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyK,
        monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS,
      ),
      () => useUi.getState().setShortcuts(true),
    );
    editorInstance.onDidChangeCursorPosition((e) => {
      if (editorInstance.hasTextFocus()) {
        useEditor.getState().setCursor(e.position.lineNumber, e.position.column);
      }
    });
    editorInstance.onDidFocusEditorText(() => {
      useEditor.getState().setActiveGroup(groupId);
    });
  };

  // The focused group's editor is the one app-level commands act on.
  useEffect(() => {
    if (!isFocusedGroup) return;
    registerEditorBridge({
      focusEditor: () => editorRef.current?.focus(),
      runEditorAction: (actionId) => {
        const ed = editorRef.current;
        if (!ed) return;
        ed.focus();
        if (actionId === 'undo' || actionId === 'redo') {
          ed.trigger('forge', actionId, null);
          return;
        }
        void ed.getAction(actionId)?.run();
      },
      formatDocument: async () => {
        await editorRef.current?.getAction('editor.action.formatDocument')?.run();
      },
      getSelectionText: () => {
        const ed = editorRef.current;
        const sel = ed?.getSelection();
        if (!ed || !sel || sel.isEmpty()) return null;
        return ed.getModel()?.getValueInRange(sel) ?? null;
      },
    });
  }, [isFocusedGroup, file.id]);

  // Apply a pending reveal (from search results / go-to-line / problems).
  useEffect(() => {
    if (!pendingReveal || pendingReveal.fileId !== file.id) return;
    const ed = editorRef.current;
    if (!ed) return;
    const { line, column } = pendingReveal;
    // Clear first so a second identical request still triggers.
    useEditor.getState().setPendingReveal(null);
    requestAnimationFrame(() => {
      ed.focus();
      ed.setPosition({ lineNumber: line, column });
      ed.revealPositionInCenterIfOutsideViewport({ lineNumber: line, column });
    });
  }, [pendingReveal, file.id]);

  return (
    <div className="file-editor">
      {isLarge && (
        <div className="editor-banner" role="note">
          Large file ({(value.length / 1024 / 1024).toFixed(1)} MB) — syntax highlighting,
          folding and minimap are disabled to keep the editor responsive.
        </div>
      )}
      <Editor
        path={uriForFile(file.id).toString()}
        language={language}
        value={value}
        theme={MONACO_THEMES[settings.theme]}
        options={options}
        keepCurrentModel
        onMount={onMount}
        loading={<div className="editor-loading">Loading editor…</div>}
        onChange={(next) => {
          if (next === undefined) return;
          useEditor.getState().setBuffer(file.id, next);
          maybeAutoRefreshPreview();
          if (useSettings.getState().settings.autoSave) {
            if (autoSaveTimer.current !== null) window.clearTimeout(autoSaveTimer.current);
            autoSaveTimer.current = window.setTimeout(() => {
              autoSaveTimer.current = null;
              saveFile(file.id);
            }, 800);
          }
        }}
      />
    </div>
  );
}
