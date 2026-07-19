/**
 * Monaco is bundled locally (no CDN) with Vite worker imports, custom
 * themes for the three app themes, and a marker listener that feeds the
 * Problems panel.
 */
import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { useConsole, type ProblemItem } from '../stores/consoleStore';
import { activeProject } from '../stores/workspaceStore';
import { getPath } from './vfs';

self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    switch (label) {
      case 'json':
        return new jsonWorker();
      case 'css':
      case 'scss':
      case 'less':
        return new cssWorker();
      case 'html':
      case 'handlebars':
      case 'razor':
        return new htmlWorker();
      case 'typescript':
      case 'javascript':
        return new tsWorker();
      default:
        return new editorWorker();
    }
  },
};

loader.config({ monaco });

export const FILE_URI_SCHEME = 'forge';

/** App theme → Monaco theme id. */
export const MONACO_THEMES: Record<import('../types').ThemeName, string> = {
  'forge-dark': 'forge-dark',
  midnight: 'forge-midnight',
  light: 'forge-light',
};

export function uriForFile(fileId: string): monaco.Uri {
  return monaco.Uri.from({ scheme: FILE_URI_SCHEME, path: `/${fileId}` });
}

export function fileIdFromUri(uri: monaco.Uri): string | null {
  if (uri.scheme !== FILE_URI_SCHEME) return null;
  return uri.path.replace(/^\//, '') || null;
}

/**
 * Editors keep their models alive across unmounts (keepCurrentModel), so
 * models are disposed explicitly when files/projects go away. Disposal is
 * deferred a tick so React can unmount any editor still attached.
 */
export function disposeFileModels(fileIds: string[]): void {
  const ids = new Set(fileIds);
  window.setTimeout(() => {
    for (const model of monaco.editor.getModels()) {
      const fileId = fileIdFromUri(model.uri);
      if (fileId && ids.has(fileId) && !model.isDisposed()) model.dispose();
    }
  }, 50);
}

export function disposeAllFileModels(): void {
  window.setTimeout(() => {
    for (const model of monaco.editor.getModels()) {
      if (fileIdFromUri(model.uri) && !model.isDisposed()) model.dispose();
    }
  }, 50);
}

let initialized = false;

export function initMonaco(): typeof monaco {
  if (initialized) return monaco;
  initialized = true;

  monaco.editor.defineTheme('forge-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '7d8590', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'ff9d5c' },
      { token: 'string', foreground: 'a5d6a7' },
      { token: 'number', foreground: 'f2cc60' },
      { token: 'type', foreground: '79c0ff' },
      { token: 'tag', foreground: 'f0876a' },
      { token: 'attribute.name', foreground: 'f2cc60' },
    ],
    colors: {
      'editor.background': '#16191f',
      'editor.foreground': '#d8dee7',
      'editor.lineHighlightBackground': '#1d222b',
      'editorLineNumber.foreground': '#4b5563',
      'editorLineNumber.activeForeground': '#9aa4b2',
      'editorIndentGuide.background1': '#252b36',
      'editor.selectionBackground': '#31445f',
      'editorCursor.foreground': '#e8833a',
      'editorWidget.background': '#1b1f27',
      'editorWidget.border': '#2c333f',
    },
  });

  monaco.editor.defineTheme('forge-midnight', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '5c6f91', fontStyle: 'italic' },
      { token: 'keyword', foreground: '82aaff' },
      { token: 'string', foreground: 'c3e88d' },
      { token: 'number', foreground: 'f78c6c' },
      { token: 'type', foreground: '7fdbca' },
      { token: 'tag', foreground: 'ff5c8a' },
    ],
    colors: {
      'editor.background': '#0d1526',
      'editor.foreground': '#c7d4ec',
      'editor.lineHighlightBackground': '#131e36',
      'editorLineNumber.foreground': '#3a4a6b',
      'editor.selectionBackground': '#24365c',
      'editorCursor.foreground': '#82aaff',
      'editorWidget.background': '#101a30',
      'editorWidget.border': '#22304e',
    },
  });

  monaco.editor.defineTheme('forge-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6a737d', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'b35900' },
      { token: 'string', foreground: '22863a' },
      { token: 'type', foreground: '0550ae' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#1f2328',
      'editor.lineHighlightBackground': '#f3f5f8',
      'editorCursor.foreground': '#b35900',
      'editor.selectionBackground': '#cfe0f7',
    },
  });

  // Relax TS/JS diagnostics a little for scratch files (still surfaces real errors).
  monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
    allowJs: true,
    checkJs: false,
    allowNonTsExtensions: true,
    target: monaco.languages.typescript.ScriptTarget.ES2020,
    lib: ['es2020', 'dom'],
  });
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    allowNonTsExtensions: true,
    target: monaco.languages.typescript.ScriptTarget.ES2020,
    jsx: monaco.languages.typescript.JsxEmit.React,
    lib: ['es2020', 'dom'],
  });

  // Feed the Problems panel from Monaco markers.
  monaco.editor.onDidChangeMarkers(() => {
    const project = activeProject();
    const markers = monaco.editor.getModelMarkers({});
    const problems: ProblemItem[] = [];
    for (const m of markers) {
      if (m.severity !== monaco.MarkerSeverity.Error && m.severity !== monaco.MarkerSeverity.Warning && m.severity !== monaco.MarkerSeverity.Info) continue;
      const fileId = fileIdFromUri(m.resource);
      if (!fileId) continue;
      const node = project?.nodes[fileId];
      problems.push({
        fileId,
        path: node && project ? getPath(project.nodes, fileId) : '(closed file)',
        severity:
          m.severity === monaco.MarkerSeverity.Error
            ? 'error'
            : m.severity === monaco.MarkerSeverity.Warning
              ? 'warning'
              : 'info',
        message: m.message,
        line: m.startLineNumber,
        column: m.startColumn,
      });
    }
    problems.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
    useConsole.getState().setProblems(problems);
  });

  return monaco;
}

export { monaco };
