import { useAI } from '../lib/ai';
import { useCallback, useEffect, useRef } from 'react';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import { useAppStore } from '../lib/store';
import { apiUrl, supabase } from '../lib/supabase';
import { toast } from 'sonner';

export function useChat(datasetId: string) {
    const { addMessage, appendToLastMessage, setStreaming } = useAppStore();
    const { connection, open } = useAI();
    const active = useRef<AbortController | null>(null);
    useEffect(() => () => active.current?.abort(), [connection, datasetId]);

    const sendQuestion = useCallback(
        async (question: string) => {
            if (!connection) return open();
            if (question.includes(connection.key)) {
                toast.error('Remove your API key from the question.');
                return;
            }
            const controller = new AbortController();
            active.current = controller;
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

            let completed = false;
            try {
                const { data: { session } } = await supabase.auth.getSession();
                const token = session?.access_token;
                if (controller.signal.aborted) return;
                if (!token || session.user.id !== connection.owner) throw new Error('Please log in again.');

                await fetchEventSource(`${apiUrl}/api/dataset/${datasetId}/query`, {
                    method: 'POST',
                    signal: controller.signal,
                    redirect: 'error',
                    cache: 'no-store',
                    openWhenHidden: true,
                    async onopen(response) {
                        if (!response.ok || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
                            if (response.status === 401) await supabase.auth.signOut({ scope: 'local' });
                            if ([400, 404, 422, 429, 502].includes(response.status)) {
                                const body = await response.json().catch(() => null);
                                if (typeof body?.detail === 'string') throw new Error(body.detail);
                            }
                            throw new Error('Chat unavailable (HTTP ' + response.status + '). Check the API connection.');
                        }
                    },
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                        'X-AI-Key': connection.key,
                        'X-AI-Provider': connection.provider,
                        'X-AI-Model': connection.model,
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
                                completed = true;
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
                                throw new Error(data.detail || 'Query failed');
                        }
                    },
                    onclose() {
                        if (!completed) throw new Error('The response ended early. Please retry.');
                    },
                    onerror(err) {
                        throw err;
                    },
                });
            } catch (err) {
                if (controller.signal.aborted) return;
                const message = err instanceof Error && !(err instanceof TypeError)
                    ? err.message : 'Cannot reach the chat service.';
                toast.error(message);
                appendToLastMessage(datasetId, message);
            } finally {
                active.current = null;
                setStreaming(false);
            }
        },
        [datasetId, addMessage, appendToLastMessage, setStreaming, connection, open]
    );

    return { sendQuestion };
}
