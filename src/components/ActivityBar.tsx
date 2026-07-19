import { Files, Search, GitBranch, Puzzle, Settings } from 'lucide-react';
import { useUi, type ActivityView } from '../stores/uiStore';
import { useEditor } from '../stores/editorStore';

const VIEWS: { id: ActivityView; label: string; icon: typeof Files }[] = [
  { id: 'explorer', label: 'Explorer', icon: Files },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'scm', label: 'Source Control (local history)', icon: GitBranch },
  { id: 'extensions', label: 'Extensions', icon: Puzzle },
];

export function ActivityBar() {
  const activityView = useUi((s) => s.activityView);
  const sidebarVisible = useUi((s) => s.sidebarVisible);
  const setActivityView = useUi((s) => s.setActivityView);

  return (
    <div className="activity-bar" role="toolbar" aria-label="Activity bar" aria-orientation="vertical">
      <div className="activity-top">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`activity-btn${activityView === id && sidebarVisible ? ' active' : ''}`}
            title={label}
            aria-label={label}
            aria-pressed={activityView === id && sidebarVisible}
            onClick={() => setActivityView(id)}
          >
            <Icon size={20} aria-hidden />
          </button>
        ))}
      </div>
      <div className="activity-bottom">
        <button
          type="button"
          className="activity-btn"
          title="Settings"
          aria-label="Settings"
          onClick={() => useEditor.getState().openTab('settings')}
        >
          <Settings size={20} aria-hidden />
        </button>
      </div>
    </div>
  );
}
