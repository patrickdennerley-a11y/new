import { Explorer } from './sidebar/Explorer';
import { SearchPanel } from './sidebar/SearchPanel';
import { SourceControlPanel } from './sidebar/SourceControlPanel';
import { ExtensionsPanel } from './sidebar/ExtensionsPanel';
import { useUi } from '../stores/uiStore';
import { ErrorBoundary } from './common/ErrorBoundary';

export function SideBar() {
  const view = useUi((s) => s.activityView);
  return (
    <div className="sidebar" role="complementary" aria-label="Sidebar">
      <ErrorBoundary label="the sidebar">
        {view === 'explorer' && <Explorer />}
        {view === 'search' && <SearchPanel />}
        {view === 'scm' && <SourceControlPanel />}
        {view === 'extensions' && <ExtensionsPanel />}
      </ErrorBoundary>
    </div>
  );
}
