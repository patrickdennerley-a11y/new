import { useEffect } from 'react';
import { Flame } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { ActivityBar } from './components/ActivityBar';
import { SideBar } from './components/SideBar';
import { EditorArea } from './components/editor/EditorArea';
import { BottomPanel, CollapsedPanelBar } from './components/panel/BottomPanel';
import { AssistantPanel } from './components/assistant/AssistantPanel';
import { PreviewPane } from './components/preview/PreviewPane';
import { StatusBar } from './components/StatusBar';
import { Toasts } from './components/common/Toasts';
import { ContextMenuHost } from './components/common/ContextMenu';
import { ConfirmDialogHost } from './components/dialogs/ConfirmDialog';
import { PromptDialogHost } from './components/dialogs/PromptDialog';
import { CommandPalette } from './components/dialogs/CommandPalette';
import { QuickOpen } from './components/dialogs/QuickOpen';
import { GoToLineDialog } from './components/dialogs/GoToLineDialog';
import { ShortcutsDialog } from './components/dialogs/ShortcutsDialog';
import { Resizer } from './components/common/Resizer';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useUi } from './stores/uiStore';
import { useWorkspace } from './stores/workspaceStore';
import { useEditor } from './stores/editorStore';
import { usePreview } from './stores/previewStore';
import { useSettings, applyTheme } from './stores/settingsStore';
import { handleGlobalKeydown } from './app/commands';
import {
  handlePreviewMessage, importProjectFromFolder, importProjectFromZip,
  initWorkspace, persistNow, schedulePersist, dirtyFileIds,
} from './app/actions';

export default function App() {
  const loaded = useWorkspace((s) => s.loaded);
  const sidebarVisible = useUi((s) => s.sidebarVisible);
  const sidebarWidth = useUi((s) => s.sidebarWidth);
  const panelVisible = useUi((s) => s.panelVisible);
  const panelHeight = useUi((s) => s.panelHeight);
  const assistantVisible = useUi((s) => s.assistantVisible);
  const assistantWidth = useUi((s) => s.assistantWidth);
  const previewVisible = usePreview((s) => s.visible);
  const previewWidth = usePreview((s) => s.width);
  const theme = useSettings((s) => s.settings.theme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    void initWorkspace();
  }, []);

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleGlobalKeydown(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Preview console bridge.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => handlePreviewMessage(e.data);
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Persist on any workspace / buffer change (debounced).
  useEffect(() => {
    const unsub1 = useWorkspace.subscribe(() => schedulePersist());
    const unsub2 = useEditor.subscribe((state, prev) => {
      if (state.buffers !== prev.buffers) schedulePersist();
    });
    return () => {
      unsub1();
      unsub2();
    };
  }, []);

  // Flush pending saves when leaving; warn about unsaved buffers (they are
  // persisted, but the browser prompt gives the save a moment to finish).
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      void persistNow();
      if (dirtyFileIds().length > 0) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  if (!loaded) {
    return (
      <div className="splash">
        <Flame size={40} aria-hidden />
        <p>Loading workspace…</p>
      </div>
    );
  }

  return (
    <ErrorBoundary label="Forge IDE">
      <div className="app">
        <TopBar />
        <div className="main-row">
          <ActivityBar />
          {sidebarVisible && (
            <>
              <div className="sidebar-wrap" style={{ width: sidebarWidth }}>
                <SideBar />
              </div>
              <Resizer
                direction="horizontal"
                ariaLabel="Resize sidebar"
                onResize={(d) => useUi.getState().setSidebarWidth(useUi.getState().sidebarWidth + d)}
                onDoubleClick={() => useUi.getState().setSidebarWidth(250)}
              />
            </>
          )}
          <div className="center-col">
            <div className="editor-row">
              <ErrorBoundary label="the editor area">
                <EditorArea />
              </ErrorBoundary>
              {previewVisible && (
                <>
                  <Resizer
                    direction="horizontal"
                    ariaLabel="Resize preview"
                    onResize={(d) => usePreview.getState().setWidth(usePreview.getState().width - d)}
                  />
                  <div className="preview-wrap" style={{ width: previewWidth }}>
                    <ErrorBoundary label="the preview">
                      <PreviewPane />
                    </ErrorBoundary>
                  </div>
                </>
              )}
            </div>
            {panelVisible ? (
              <>
                <Resizer
                  direction="vertical"
                  ariaLabel="Resize panel"
                  onResize={(d) => useUi.getState().setPanelHeight(useUi.getState().panelHeight - d)}
                  onDoubleClick={() => useUi.getState().setPanelHeight(220)}
                />
                <div className="panel-wrap" style={{ height: panelHeight }}>
                  <BottomPanel />
                </div>
              </>
            ) : (
              <CollapsedPanelBar />
            )}
          </div>
          {assistantVisible && (
            <>
              <Resizer
                direction="horizontal"
                ariaLabel="Resize assistant panel"
                onResize={(d) => useUi.getState().setAssistantWidth(useUi.getState().assistantWidth - d)}
              />
              <div className="assistant-wrap" style={{ width: assistantWidth }}>
                <ErrorBoundary label="the assistant">
                  <AssistantPanel />
                </ErrorBoundary>
              </div>
            </>
          )}
        </div>
        <StatusBar />

        {/* Overlays */}
        <CommandPalette />
        <QuickOpen />
        <GoToLineDialog />
        <ShortcutsDialog />
        <ConfirmDialogHost />
        <PromptDialogHost />
        <ContextMenuHost />
        <Toasts />

        {/* Hidden import inputs (triggered from menus/commands) */}
        <input
          id="zip-import-input"
          type="file"
          accept=".zip,application/zip"
          className="visually-hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importProjectFromZip(file);
          }}
        />
        <input
          id="folder-import-input"
          type="file"
          className="visually-hidden"
          aria-hidden
          tabIndex={-1}
          // @ts-expect-error webkitdirectory is non-standard but widely supported
          webkitdirectory=""
          multiple
          onChange={(e) => {
            const files = e.target.files;
            if (files && files.length > 0) void importProjectFromFolder(files);
            e.target.value = '';
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
