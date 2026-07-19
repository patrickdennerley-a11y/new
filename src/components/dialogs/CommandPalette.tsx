import { useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import { PaletteOverlay, type PaletteItem } from './PaletteOverlay';
import { paletteCommands } from '../../app/commands';
import { fuzzyScore } from '../../services/search';
import { useUi } from '../../stores/uiStore';

export function CommandPalette() {
  const visible = useUi((s) => s.commandPaletteVisible);
  const setVisible = useUi((s) => s.setCommandPalette);

  const items = useCallback((query: string): PaletteItem[] => {
    const commands = paletteCommands();
    const scored = commands
      .map((c) => ({
        c,
        score: query ? fuzzyScore(query, `${c.category} ${c.title}`) : 0,
      }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score || a.c.title.localeCompare(b.c.title));
    return scored.map(({ c }) => ({
      id: c.id,
      label: `${c.category}: ${c.title}`,
      hint: c.shortcut,
      disabled: c.enabled ? !c.enabled() : false,
    }));
  }, []);

  if (!visible) return null;
  return (
    <PaletteOverlay
      placeholder="Type a command…"
      prefix={<ChevronRight size={14} className="palette-prefix-icon" aria-hidden />}
      items={items}
      onClose={() => setVisible(false)}
      onPick={(id) => {
        const cmd = paletteCommands().find((c) => c.id === id);
        cmd?.run();
      }}
    />
  );
}
