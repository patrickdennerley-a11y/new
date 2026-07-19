import { create } from 'zustand';
import type { ConsoleEntry, OutputEntry } from '../types';
import { makeId } from '../services/vfs';

export interface ProblemItem {
  fileId: string | null;
  path: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  line: number;
  column: number;
}

interface ConsoleStore {
  debugEntries: ConsoleEntry[];
  outputEntries: OutputEntry[];
  problems: ProblemItem[];
  addDebug: (level: ConsoleEntry['level'], text: string, source?: string) => void;
  clearDebug: () => void;
  addOutput: (text: string) => void;
  clearOutput: () => void;
  setProblems: (problems: ProblemItem[]) => void;
}

const MAX_ENTRIES = 1000;

export const useConsole = create<ConsoleStore>((set) => ({
  debugEntries: [],
  outputEntries: [],
  problems: [],
  addDebug: (level, text, source) =>
    set((s) => ({
      debugEntries: [
        ...s.debugEntries.slice(-MAX_ENTRIES),
        { id: makeId('dc'), level, text, source, timestamp: Date.now() },
      ],
    })),
  clearDebug: () => set({ debugEntries: [] }),
  addOutput: (text) =>
    set((s) => ({
      outputEntries: [
        ...s.outputEntries.slice(-MAX_ENTRIES),
        { id: makeId('out'), text, timestamp: Date.now() },
      ],
    })),
  clearOutput: () => set({ outputEntries: [] }),
  setProblems: (problems) => set({ problems }),
}));

export const logOutput = (text: string) => useConsole.getState().addOutput(text);
export const logDebug = (level: ConsoleEntry['level'], text: string, source?: string) =>
  useConsole.getState().addDebug(level, text, source);
