import { create } from 'zustand';
import type { AssistantMessage } from '../types';
import { makeId } from '../services/vfs';

interface AssistantStore {
  messages: AssistantMessage[];
  busy: boolean;
  addMessage: (msg: Omit<AssistantMessage, 'id' | 'timestamp'>) => string;
  updateProposalStatus: (messageId: string, status: 'accepted' | 'rejected') => void;
  setBusy: (v: boolean) => void;
  clear: () => void;
}

export const useAssistant = create<AssistantStore>((set) => ({
  messages: [],
  busy: false,
  addMessage: (msg) => {
    const id = makeId('am');
    set((s) => ({
      messages: [...s.messages, { ...msg, id, timestamp: Date.now() }],
    }));
    return id;
  },
  updateProposalStatus: (messageId, status) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId && m.proposal ? { ...m, proposal: { ...m.proposal, status } } : m,
      ),
    })),
  setBusy: (v) => set({ busy: v }),
  clear: () => set({ messages: [] }),
}));
