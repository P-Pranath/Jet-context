import type { SupabaseClient } from '@supabase/supabase-js';

// Read the fragment before the SDK consumes it. Old emails may land at the site root.
export function recoveryCallback(url: URL) {
    const params = new URLSearchParams(url.hash.slice(1));
    const type = params.get('type') || url.searchParams.get('type');
    const error = params.has('error') || url.searchParams.has('error');
    if (type && type !== 'recovery') return null;
    if (error && !type && url.pathname === '/login') return null;
    if (type !== 'recovery' && url.pathname !== '/reset-password' && !error) return null;

    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    const token_hash = url.searchParams.get('token_hash');
    return async (client: SupabaseClient) => {
        if (error) return null;
        const result = token_hash
            ? await client.auth.verifyOtp({ token_hash, type: 'recovery' })
            : access_token && refresh_token
                ? await client.auth.setSession({ access_token, refresh_token })
                : null;
        return result?.data.session?.user.id ?? null;
    };
}
