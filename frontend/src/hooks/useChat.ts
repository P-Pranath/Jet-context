import { useCallback } from 'react';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { useAppStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import { toast } from 'sonner';

const API_URL = import.meta.env.VITE_API_URL || '';

export function useChat(datasetId: string) {
    const { addMessage, appendToLastMessage, setStreaming } = useAppStore();

    const sendQuestion = useCallback(
        async (question: string) => {
            // Add user message
            addMessage(datasetId, {
                id: crypto.randomUUID(),
                role: 'user',
                content: question,
                timestamp: new Date(),
            });

            // Add empty assistant message to stream into
            const assistantId = crypto.randomUUID();
            addMessage(datasetId, {
                id: assistantId,
                role: 'assistant',
                content: '',
                thinking: [],
                timestamp: new Date(),
            });

            setStreaming(true);

            // Get fresh token
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;

            if (!token) {
                toast.error('Not authenticated. Please log in again.');
                setStreaming(false);
                return;
            }

            try {
                await fetchEventSource(`${API_URL}/api/dataset/${datasetId}/query`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ question }),
                    onmessage(ev) {
                        if (!ev.data) return;
                        const data = JSON.parse(ev.data);

                        switch (ev.event) {
                            case 'thinking':
                                // Update the assistant message's thinking steps
                                useAppStore.setState((s) => {
                                    const msgs = [...(s.messages[datasetId] || [])];
                                    const last = { ...msgs[msgs.length - 1] };
                                    last.thinking = [...(last.thinking || []), data.step || 'Processing...'];
                                    msgs[msgs.length - 1] = last;
                                    return { messages: { ...s.messages, [datasetId]: msgs } };
                                });
                                break;

                            case 'token':
                                appendToLastMessage(datasetId, data.content);
                                break;

                            case 'done':
                                // Mark the message as complete with metadata and clear streaming
                                useAppStore.setState((s) => {
                                    const msgs = [...(s.messages[datasetId] || [])];
                                    const last = { ...msgs[msgs.length - 1] };
                                    last.tokens = {
                                        prompt: data.prompt_tokens || 0,
                                        completion: data.completion_tokens || 0,
                                        total: data.total_tokens || 0,
                                    };
                                    last.source = data.source || 'live';
                                    // Clear thinking steps now that the response is complete
                                    last.thinkingDone = true;
                                    msgs[msgs.length - 1] = last;
                                    return {
                                        messages: { ...s.messages, [datasetId]: msgs },
                                        isStreaming: false, // Stop streaming immediately on done
                                    };
                                });
                                break;

                            case 'error':
                                toast.error(data.detail || 'Query failed');
                                setStreaming(false);
                                break;
                        }
                    },
                    onclose() {
                        setStreaming(false);
                    },
                    onerror(err) {
                        toast.error('Stream connection error');
                        setStreaming(false);
                        throw err;
                    },
                });
            } catch {
                setStreaming(false);
            }
        },
        [datasetId, addMessage, appendToLastMessage, setStreaming]
    );

    return { sendQuestion };
}
