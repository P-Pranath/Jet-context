import { matchesReset, signupStep } from '../src/lib/authFlow.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { checkAuth } from '../checkAuth.ts';
import { recoveryCallback } from '../src/lib/recovery.ts';
import { readConfig } from '../src/lib/config.ts';

const env = {
    VITE_SUPABASE_URL: 'https://project.supabase.co/',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    VITE_API_URL: 'https://api.example.com/',
};

test('hosted config requires HTTPS origins and local development permits the API proxy', () => {
    const hosted = readConfig(env, true);
    assert.deepEqual(hosted.errors, []);
    assert.equal(hosted.apiUrl, 'https://api.example.com');
    assert.equal(readConfig({}, true).errors.length, 3);
    for (const url of ['http://localhost:8000', 'https://placeholder.supabase.co', 'https://host/auth/v1']) {
        assert.ok(readConfig({ ...env, VITE_SUPABASE_URL: url }, true).errors.length);
    }
    assert.deepEqual(readConfig({ ...env, VITE_API_URL: '' }, false).errors, []);
});

test('legacy anon keys must match the project and privileged keys are rejected', () => {
    for (const [role, ref, valid] of [['anon', 'project', true], ['anon', 'wrong', false], ['service_role', 'project', false]]) {
        const payload = Buffer.from(JSON.stringify({ role, ref })).toString('base64url');
        const config = readConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_SUPABASE_ANON_KEY: 'header.' + payload + '.sig' }, true);
        assert.equal(config.errors.length === 0, valid);
    }
});

test('login and signup use the same configured Supabase project and public key', async (t) => {
    const server = await createServer({
        optimizeDeps: { noDiscovery: true }, configFile: false, envFile: false, server: { middlewareMode: true, hmr: false },
        define: Object.fromEntries(Object.entries(env).map(([k, v]) => ['import.meta.env.' + k, JSON.stringify(v)])),
    });
    t.after(() => server.close());
    const urls = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        urls.push(new URL(url).origin + new URL(url).pathname);
        assert.equal(new Headers(init.headers).get('apikey'), env.VITE_SUPABASE_PUBLISHABLE_KEY);
        return Response.json({ message: 'mock response' }, { status: 400 });
    });
    const { supabase } = await server.ssrLoadModule('/src/lib/supabase.ts');
    const credentials = { email: 'person@example.com', password: 'test-only' };
    assert.equal((await supabase.auth.signInWithPassword(credentials)).error.message, 'mock response');
    assert.equal((await supabase.auth.signUp(credentials)).error.message, 'mock response');
    assert.deepEqual(urls, ['https://project.supabase.co/auth/v1/token', 'https://project.supabase.co/auth/v1/signup']);
});

test('Vercel checks public settings and catches a rejected key', async (t) => {
    const { supabaseUrl, key } = readConfig(env, true);
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(url, 'https://project.supabase.co/auth/v1/settings');
        assert.equal(options.headers.apikey, key);
        return new Response(null, { status: 401 });
    });
    await assert.rejects(checkAuth(supabaseUrl, key), /rejected the public key/);
});

test('recovery takes priority over the landing page and regular login', async () => {
    const client = { auth: { async setSession(tokens) {
        assert.deepEqual(tokens, { access_token: 'access', refresh_token: 'refresh' });
        return { data: { session: { user: { id: 'owner' } } } };
    } } };
    for (const path of ['/', '/login', '/reset-password']) {
        const url = new URL(path + '#type=recovery&access_token=access&refresh_token=refresh', 'https://site.example');
        assert.equal(await recoveryCallback(url)(client), 'owner');
    }
    assert.equal(recoveryCallback(new URL('https://site.example/login#type=signup')), null);
});

test('missing or expired reset credentials cannot reuse an unrelated login', async () => {
    for (const path of ['/reset-password', '/#error=access_denied&error_code=otp_expired', '/login#type=recovery']) {
        const callback = recoveryCallback(new URL(path, 'https://site.example'));
        assert.equal(await callback({}), null);
    }
});

test('duplicate or ambiguous signup goes to sign-in without a confirmation prompt', () => {
    for (const code of ['email_exists', 'user_already_exists']) {
        assert.equal(signupStep({ error: { code } }), 'existing');
    }
    const user = { id: 'a', confirmation_sent_at: '2026-01-01', identities: [] };
    assert.equal(signupStep({ data: { user } }), 'sign-in');
    assert.equal(signupStep({ data: { user: { id: 'b' } } }), 'sign-in');
    assert.equal(signupStep({ data: { user: { ...user, identities: [{}] } } }), 'pending');
    assert.equal(signupStep({ data: { session: {} } }), 'signed-in');
    assert.throws(() => signupStep({ error: new Error('rate limited') }), /rate limited/);
});

test('password completion applies only to the matching account and active request', () => {
    const user = { id: 'a', email: 'user@example.com' };
    assert.equal(matchesReset('a', user, 'USER@example.com'), true);
    assert.equal(matchesReset('a', user, undefined, 'a'), true);
    assert.equal(matchesReset('a', user, undefined, 'b'), false);
    assert.equal(matchesReset('a', user, 'other@example.com'), false);
    assert.equal(matchesReset('b', user, user.email), false);
    assert.equal(matchesReset('a', undefined, user.email), false);
    assert.equal(matchesReset(null, user, user.email), false);
});
