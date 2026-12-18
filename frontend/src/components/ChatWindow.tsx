import { useState, useRef, useEffect } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { useAppStore } from '../lib/store';
import type { ChatMessage as ChatMessageType } from '../lib/store';
import ChatMessage from './ChatMessage';
import { cn } from '../lib/utils';
import api from '../lib/axios';

interface Props {
    datasetId: string;
}

export default function ChatWindow({ datasetId }: Props) {
    const [input, setInput] = useState('');
    const { sendQuestion } = useChat(datasetId);
    const messages = useAppStore((s) => s.messages[datasetId] || []);
    const isStreaming = useAppStore((s) => s.isStreaming);
    const historyLoaded = useAppStore((s) => s.historyLoaded[datasetId]);
    const loadHistory = useAppStore((s) => s.loadHistory);
    const bottomRef = useRef<HTMLDivElement>(null);

    // Load chat history from backend on mount (once per dataset)
    useEffect(() => {
        if (historyLoaded) return;

        const fetchHistory = async () => {
            try {
                const res = await api.get(`/api/dataset/${datasetId}/queries`);
                const queries = res.data?.queries || [];

                if (queries.length > 0) {
                    // Convert backend query records into chat messages (oldest first)
                    const historicalMessages: ChatMessageType[] = [];
                    const sorted = [...queries].sort(
                        (a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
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
            } catch (err) {
                // Silently fail — empty chat is acceptable fallback
                console.warn('Failed to load chat history:', err);
                loadHistory(datasetId, []);
            }
        };

        fetchHistory();
    }, [datasetId, historyLoaded, loadHistory]);

    // Auto-scroll
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = input.trim();
        if (!q || isStreaming) return;
        setInput('');
        sendQuestion(q);
    };

    return (
        <div className="flex flex-col h-full">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-60">
                        <div className="w-16 h-16 rounded-2xl bg-accent/10 flex items-center justify-center">
                            <Send className="w-7 h-7 text-accent" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-text-primary">Ask anything about your data</p>
                            <p className="text-xs text-text-muted mt-1">
                                Try: "What are the top 5 values?" or "Show me a summary"
                            </p>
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
                <form onSubmit={handleSubmit} className="flex items-center gap-3">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ask a question about your data..."
                        disabled={isStreaming}
                        className={cn(
                            'flex-1 px-4 py-3 rounded-xl bg-bg-tertiary border border-border text-sm text-text-primary placeholder-text-muted',
                            'focus:outline-none focus:border-accent/50 focus:ring-1 focus:ring-accent/20 transition-all',
                            isStreaming && 'opacity-50 cursor-not-allowed'
                        )}
                    />
                    <button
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
                </form>
            </div>
        </div>
    );
}
