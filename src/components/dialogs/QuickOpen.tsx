import { useCallback } from 'react';
import { FileText } from 'lucide-react';
import { PaletteOverlay, type PaletteItem } from './PaletteOverlay';
import { fuzzyScore } from '../../services/search';
import { allFiles } from '../../services/vfs';
import { useUi } from '../../stores/uiStore';
import { useActiveProject } from '../../stores/workspaceStore';
import { openFile } from '../../app/actions';

export function QuickOpen() {
  const visible = useUi((s) => s.quickOpenVisible);
  const setVisible = useUi((s) => s.setQuickOpen);
  const project = useActiveProject();

  const items = useCallback(
    (query: string): PaletteItem[] => {
      if (!project) return [];
      const files = allFiles(project.nodes);
      return files
        .map((f) => ({ f, score: query ? fuzzyScore(query, f.path) : 0 }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path))
        .slice(0, 100)
        .map(({ f }) => {
          const slash = f.path.lastIndexOf('/');
          return {
            id: f.id,
            label: f.path.slice(slash + 1),
            detail: slash > 0 ? f.path.slice(0, slash) : '',
          };
        });
    },
    [project],
  );

  if (!visible) return null;
  return (
    <PaletteOverlay
      placeholder="Go to file…"
      prefix={<FileText size={14} className="palette-prefix-icon" aria-hidden />}
      items={items}
      onClose={() => setVisible(false)}
      onPick={(fileId) => openFile(fileId)}
      emptyText={project ? 'No files match' : 'No project open'}
    />
  );
}
