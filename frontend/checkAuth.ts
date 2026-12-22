// Only request public settings. Never submit credentials or create a test user during a build.
export async function checkAuth(url: string, key: string) {
    const response = await fetch(url + '/auth/v1/settings', {
        headers: { apikey: key },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
    }).catch(() => null);

    if (!response) {
        console.warn('Cannot reach Supabase Auth. Check VITE_SUPABASE_URL and whether the project is active.');
        return;
    }
    if (response.status === 401 || response.status === 403) {
        throw new Error('Supabase Auth rejected the public key. Check that it belongs to VITE_SUPABASE_URL.');
    }
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        console.warn('Supabase Auth settings unavailable (HTTP ' + response.status + '). Check the project URL and status.');
        return;
    }
    const settings = await response.json() as { external?: { email?: boolean }, disable_signup?: boolean };
    if (!settings.external?.email) console.warn('Check the Supabase email provider. Email login may be disabled.');
    if (settings.disable_signup) console.warn('Supabase has disabled new signups.');
    console.info('Supabase Auth settings reached with the configured public key.');
}
