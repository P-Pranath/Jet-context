import { recoveryCallback } from './recovery';
import { createClient } from '@supabase/supabase-js';
import { useAppStore } from './store';
import { queryClient } from './queryClient';
import { config } from './environment';

export const apiUrl = config.apiUrl;

const url = typeof window !== 'undefined' ? new URL(window.location.href) : null;
const callback = url && recoveryCallback(url);
if (callback) {
    window.history.replaceState(null, '', '/reset-password');
} else if (url && (url.searchParams.has('error') || new URLSearchParams(url.hash.slice(1)).has('error'))) {
    window.history.replaceState(null, '', '/login?confirmation=expired');
}

export const supabase = createClient(config.supabaseUrl, config.key, {
    global: {
        async fetch(input, init) {
            try {
                return await fetch(input, init);
            } catch (error) {
                if (!(error instanceof TypeError)) throw error;
                throw new Error('Cannot reach the sign-in service. Check your connection and try again. If this persists, contact the site owner.');
            }
        },
    },
});

let previousUser: string | undefined;
supabase.auth.onAuthStateChange((event, session) => {
    const nextUser = session?.user.id;
    if (event === 'SIGNED_OUT' || (previousUser && nextUser !== previousUser)) {
        queryClient.clear();
        useAppStore.setState(useAppStore.getInitialState(), true);
    }
    previousUser = nextUser;
});

// A signed-in browser alone must never make a broken recovery link look valid.
export const recoveryUser = callback ? callback(supabase).catch(() => null) : Promise.resolve(null);
