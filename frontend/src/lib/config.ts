export function readConfig(env: Record<string, string | undefined>, hosted: boolean) {
    const errors: string[] = [];
    function origin(name: string) {
        const value = env[name]?.trim() || '';
        if (!hosted && !value && name === 'VITE_API_URL') return '';
        try {
            const url = new URL(value);
            const local = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname);
            if (url.username || url.password || url.search || url.hash ||
                !/^\/*$/.test(url.pathname) || (hosted && local) ||
                (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
                ['placeholder.supabase.co', 'your-project.supabase.co'].includes(url.hostname)) {
                throw new Error();
            }
            return url.origin;
        } catch {
            errors.push(name);
            return '';
        }
    }

    const supabaseUrl = origin('VITE_SUPABASE_URL');
    const apiUrl = origin('VITE_API_URL');
    const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim() || '';
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
        try {
            const parts = key.split('.');
            const claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
            if (parts.length !== 3 || claims.role !== 'anon' ||
                (claims.ref && supabaseUrl.endsWith('.supabase.co') &&
                    supabaseUrl !== 'https://' + claims.ref + '.supabase.co')) throw new Error();
        } catch {
            errors.push('VITE_SUPABASE_PUBLISHABLE_KEY or VITE_SUPABASE_ANON_KEY');
        }
    }
    return { supabaseUrl, apiUrl, key, errors };
}
