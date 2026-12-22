import { useState, useRef, useEffect } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { useAI } from '../lib/ai';
import { useChat } from '../hooks/useChat';
import { useAppStore } from '../lib/store';
import type { ChatMessage as ChatMessageType } from '../lib/store';
import ChatMessage from './ChatMessage';
import { cn } from '../lib/utils';
import api from '../lib/axios';

interface HistoryEntry {
    id: string;
    created_at: string;
    question: string;
    answer: string | null;
    prompt_tokens: number;
    completion_tokens: number;
}

interface Props {
    datasetId: string;
}

export default function ChatWindow({ datasetId }: Props) {
    const [input, setInput] = useState('');
    const ai = useAI();
    const { sendQuestion } = useChat(datasetId);
    const messages = useAppStore((s) => s.messages[datasetId] || []);
    const isStreaming = useAppStore((s) => s.isStreaming);
    const historyLoaded = useAppStore((s) => s.historyLoaded[datasetId]);
    const loadHistory = useAppStore((s) => s.loadHistory);
    const bottomRef = useRef<HTMLDivElement>(null);

    // Load chat history from backend on mount (once per dataset)
    useEffect(() => {
        if (historyLoaded) return;

        let cancelled = false;
        const fetchHistory = async () => {
            try {
                const res = await api.get<{ queries: HistoryEntry[] }>(`/api/dataset/${datasetId}/queries`);
                if (cancelled) return;
                const queries = res.data?.queries || [];

                if (queries.length > 0) {
                    // Convert backend query records into chat messages (oldest first)
                    const historicalMessages: ChatMessageType[] = [];
                    const sorted = [...queries].sort(
                        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
                    );

                    for (const q of sorted) {
                        // User question
                        historicalMessages.push({
                            id: `hist-q-${q.id}`,
                            role: 'user',
                            content: q.question,
                            timestamp: new Date(q.created_at),
                        });
                        // Assistant answer
                        historicalMessages.push({
                            id: `hist-a-${q.id}`,
                            role: 'assistant',
                            content: q.answer || '',
                            thinkingDone: true,
                            tokens: {
                                prompt: q.prompt_tokens || 0,
                                completion: q.completion_tokens || 0,
                                total: (q.prompt_tokens || 0) + (q.completion_tokens || 0),
                            },
                            source: 'history',
                            timestamp: new Date(q.created_at),
                        });
                    }

                    loadHistory(datasetId, historicalMessages);
                } else {
                    // Mark as loaded even if empty
                    loadHistory(datasetId, []);
                }
            } catch {
                if (cancelled) return;
                // Silently fail — empty chat is acceptable fallback
                loadHistory(datasetId, []);
            }
        };

        fetchHistory();
        return () => { cancelled = true; };
    }, [datasetId, historyLoaded, loadHistory]);

    // Auto-scroll
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = input.trim();
        if (!q || isStreaming) return;
        if (!ai.connection) return ai.open();
        setInput('');
        sendQuestion(q);
    };

    return (
        <div className="flex flex-col h-full">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-6">
                {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center min-h-full text-center py-4">
                        <div className="eyebrow mb-4">Dataset chat</div>
                        <h2 className="font-semibold text-2xl tracking-tight">What would you like to know?</h2>
                        <p className="text-sm text-text-secondary mt-2 mb-6">Choose a starting question or write your own.</p>
                        <div className="flex flex-wrap justify-center gap-2 max-w-md">
                            {['Summarize this dataset', 'Which columns have missing values?', 'How many rows are there?'].map(question => (
                                <button key={question} type="button" onClick={() => setInput(question)}
                                    className="text-sm px-4 py-2.5 rounded-xl border border-border bg-bg-card hover:border-info hover:text-info">
                                    {question}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {messages.map((msg) => (
                    <ChatMessage
                        key={msg.id}
                        role={msg.role}
                        content={msg.content}
                        thinking={msg.thinking}
                        thinkingDone={msg.thinkingDone}
                        tokens={msg.tokens}
                        source={msg.source}
                    />
                ))}
                <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="border-t border-border p-4">
                {!ai.connection ? (
                    <button type="button" onClick={ai.open} className="auth-action btn-jet text-sm">Connect your AI provider to chat</button>
                ) : <form onSubmit={handleSubmit} className="flex items-center gap-3">
                    <input
                        aria-label="Ask a question"
                        type="text"
                        maxLength={2000}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ask a question about your data..."
                        disabled={isStreaming}
                        className={cn(
                            'min-w-0 flex-1 px-3 py-3 rounded-xl bg-bg-tertiary border border-border text-sm text-text-primary placeholder-text-muted',
                            'focus:outline-none focus:border-accent/50 focus:ring-1 focus:ring-accent/20 transition-all',
                            isStreaming && 'opacity-50 cursor-not-allowed'
                        )}
                    />
                    <button
                        aria-label="Send question"
                        type="submit"
                        disabled={isStreaming || !input.trim()}
                        className={cn(
                            'px-4 py-3 rounded-xl btn-jet flex items-center gap-2',
                            (isStreaming || !input.trim()) && 'opacity-50 cursor-not-allowed'
                        )}
                    >
                        {isStreaming ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <Send className="w-4 h-4" />
                        )}
                    </button>
                </form>}
            </div>
        </div>
    );
}
