import { create } from 'zustand';

export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    thinking?: string[];
    thinkingDone?: boolean;
    tokens?: { prompt: number; completion: number; total: number };
    source?: string;
    timestamp: Date;
}

interface AppState {
    // Chat
    messages: Record<string, ChatMessage[]>;
    isStreaming: boolean;
    historyLoaded: Record<string, boolean>;
    addMessage: (datasetId: string, msg: ChatMessage) => void;
    appendToLastMessage: (datasetId: string, token: string) => void;
    setStreaming: (v: boolean) => void;
    clearMessages: (datasetId: string) => void;
    loadHistory: (datasetId: string, msgs: ChatMessage[]) => void;

    // Sidebar
    sidebarOpen: boolean;
    toggleSidebar: () => void;
}

export const useAppStore = create<AppState>((set, _get) => ({
    messages: {},
    isStreaming: false,
    historyLoaded: {},

    addMessage: (datasetId, msg) =>
        set((s) => ({
            messages: {
                ...s.messages,
                [datasetId]: [...(s.messages[datasetId] || []), msg],
            },
        })),

    appendToLastMessage: (datasetId, token) =>
        set((s) => {
            const msgs = [...(s.messages[datasetId] || [])];
            if (msgs.length > 0) {
                const last = { ...msgs[msgs.length - 1] };
                last.content += token;
                msgs[msgs.length - 1] = last;
            }
            return { messages: { ...s.messages, [datasetId]: msgs } };
        }),

    setStreaming: (v) => set({ isStreaming: v }),

    clearMessages: (datasetId) =>
        set((s) => ({
            messages: { ...s.messages, [datasetId]: [] },
        })),

    // Load historical messages from backend (only once per dataset)
    loadHistory: (datasetId, msgs) =>
        set((s) => ({
            messages: { ...s.messages, [datasetId]: [...msgs, ...(s.messages[datasetId] || [])] },
            historyLoaded: { ...s.historyLoaded, [datasetId]: true },
        })),

    sidebarOpen: true,
    toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
