import type { DiffPayload } from '../../types';
import { MONACO_THEMES } from '../../services/monacoSetup';
import { useSettings } from '../../stores/settingsStore';
import { MonacoDiff } from '../common/MonacoDiff';

export function DiffView({ diff }: { diff: DiffPayload }) {
  const settings = useSettings((s) => s.settings);
  return (
    <div className="diff-view">
      <div className="diff-header">
        <span className="diff-title">{diff.path}</span>
        <span className="diff-legend">last snapshot ⟷ current</span>
      </div>
      <div className="diff-body">
        <MonacoDiff
          original={diff.original}
          modified={diff.modified}
          language={diff.language}
          theme={MONACO_THEMES[settings.theme]}
          fontSize={settings.fontSize}
          fontFamily={settings.fontFamily}
        />
      </div>
    </div>
  );
}
