import { createContext, useContext } from 'react';
import { apiUrl, supabase } from './supabase';

export const providers = {
    openai: 'OpenAI',
    groq: 'Groq',
    gemini: 'Google Gemini',
    deepseek: 'DeepSeek',
};

export type ProviderName = keyof typeof providers;
export interface Connection {
    provider: ProviderName;
    model: string;
    key: string;
    owner: string;
}

interface Settings {
    connection: Connection | null;
    open: () => void;
}

export const AIContext = createContext<Settings | null>(null);

export function useAI() {
    const settings = useContext(AIContext);
    if (!settings) throw new Error('AI settings unavailable.');
    return settings;
}

export async function loadModels(provider: ProviderName, key: string, owner: string, signal: AbortSignal) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || session.user.id !== owner) throw new Error('Please sign in again.');
    const response = await fetch(apiUrl + '/api/ai/models', {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal,
        headers: {
            Authorization: 'Bearer ' + session.access_token,
            'X-AI-Provider': provider,
            'X-AI-Key': key,
        },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body?.models) || !body.models.length) {
        if (response.status === 401) throw new Error('Your session expired. Sign in again.');
        if (response.status === 429) throw new Error('Too many requests. Please wait a minute.');
        if ([400, 502].includes(response.status) && typeof body?.detail === 'string') throw new Error(body.detail);
        throw new Error('Model discovery is unavailable. Check the JetContext API deployment.');
    }
    return body.models as string[];
}
