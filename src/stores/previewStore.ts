import { create } from 'zustand';

export type PreviewPlacement = 'side' | 'tab';

interface PreviewStore {
  /** The assembled HTML document, or null when nothing has been built yet. */
  html: string | null;
  entryPath: string | null;
  /** Failure reason when the last build could not produce a preview. */
  failure: string | null;
  visible: boolean;
  placement: PreviewPlacement;
  width: number;
  /** Increments on each build so the iframe remounts. */
  buildCount: number;
  lastBuiltAt: number | null;

  setBuild: (html: string, entryPath: string) => void;
  setFailure: (reason: string) => void;
  setVisible: (v: boolean) => void;
  setPlacement: (p: PreviewPlacement) => void;
  setWidth: (w: number) => void;
  reset: () => void;
}

export const usePreview = create<PreviewStore>((set) => ({
  html: null,
  entryPath: null,
  failure: null,
  visible: false,
  placement: 'side',
  width: 420,
  buildCount: 0,
  lastBuiltAt: null,

  setBuild: (html, entryPath) =>
    set((s) => ({
      html,
      entryPath,
      failure: null,
      buildCount: s.buildCount + 1,
      lastBuiltAt: Date.now(),
    })),
  setFailure: (reason) => set({ failure: reason }),
  setVisible: (v) => set({ visible: v }),
  setPlacement: (p) => set({ placement: p }),
  setWidth: (w) => set({ width: Math.min(Math.max(w, 260), 900) }),
  reset: () => set({ html: null, entryPath: null, failure: null, visible: false, lastBuiltAt: null }),
}));
