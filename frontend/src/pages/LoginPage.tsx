import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { authProblem, signupStep } from '../lib/authFlow';
import EmailRequest from '../components/EmailRequest';
import { Brand, Contours } from '../components/Brand';
import { useAuth } from '../hooks/useAuth';
import { recoveryUser, supabase } from '../lib/supabase';

const copy = {
    login: ['Welcome back', 'Sign in to explore your datasets and saved chats.', 'Sign in'],
    signup: ['Create your account', 'Get started with your first CSV.', 'Create account'],
    forgot: ['Forgot your password?', 'Enter your email and we’ll send you a link to choose a new password.', 'Send reset link'],
    reset: ['Choose a new password', 'Use a password you haven’t used here before.', 'Update password'],
} as const;

function PasswordField({ confirm = false, login = false }) {
    const [visible, setVisible] = useState(false);
    const id = confirm ? 'confirm' : 'password';
    const label = confirm ? 'Confirm new password' : login ? 'Password' : 'New password';
    return (
        <div>
            <div className="flex items-center justify-between mb-2">
                <label htmlFor={id}>{label}</label>
                {login && <Link className="auth-link text-[13px]" to="/forgot-password">Forgot password?</Link>}
            </div>
            <div className="field">
                <LockKeyhole size={17} />
                <input id={id} name={id} type={visible ? 'text' : 'password'} required
                    autoComplete={login ? 'current-password' : 'new-password'}
                    placeholder={confirm ? 'Re-enter your password' : login ? 'Enter your password' : 'Create a password'} />
                <button type="button" className="p-3 hover:text-white" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
                    onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
            </div>
        </div>
    );
}

export default function LoginPage({ mode }: { mode: keyof typeof copy }) {
    const { session, loading } = useAuth();
    const [owner, setOwner] = useState<string | null>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [request, setRequest] = useState<{
        email: string; kind: 'pending' | 'unknown' | 'forgot' | 'unconfirmed'
    }>();
    const location = useLocation();
    const [deleted, setDeleted] = useState(Boolean(location.state?.accountDeleted));
    const [expired, setExpired] = useState(location.search === '?confirmation=expired');
    const [updated, setUpdated] = useState(false);
    const [title, description, action] = copy[mode];
    const reset = mode === 'reset';
    const login = mode === 'login';

    useEffect(() => {
        if (reset) void recoveryUser.then(setOwner);
    }, [reset]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const fields = new FormData(event.currentTarget);
        const email = String(fields.get('email') ?? '').trim();
        const password = String(fields.get('password') ?? '');
        setError('');
        setDeleted(false);
        setExpired(false);
        if (reset && password !== fields.get('confirm')) {
            setError('The passwords don’t match. Please enter the same password twice.');
            return;
        }
        setBusy(true);
        try {
            const origin = window.location.origin;
            if (mode === 'forgot') {
                const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: origin + '/reset-password' });
                if (result.error) throw result.error;
                setRequest({ email, kind: 'forgot' });
            } else if (reset) {
                const current = await supabase.auth.getSession();
                if (!owner || current.data.session?.user.id !== owner) {
                    setOwner(null);
                    return;
                }
                const result = await supabase.auth.updateUser({ password });
                if (result.error) throw result.error;
                setUpdated(true);
            } else if (login) {
                const result = await supabase.auth.signInWithPassword({ email, password });
                if (result.error) throw result.error;
            } else {
                const result = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: origin + '/login' } });
                const kind = signupStep(result);
                if (kind !== 'signed-in') setRequest({ email, kind });
            }
        } catch (err) {
            const problem = authProblem(err);
            if (problem.resend && (login || mode === 'signup')) {
                setRequest({ email, kind: login ? 'unconfirmed' : 'unknown' });
            } else {
                setError(problem.text);
            }
        } finally {
            setBusy(false);
        }
    }

    if (session && !expired && (login || mode === 'signup')) return <Navigate to="/dashboard" replace />;

    function content() {
        if (loading || (reset && owner === undefined)) return <p role="status">Checking your session…</p>;
        if (updated) return (
            <div role="status" className="space-y-5">
                <Check className="text-accent" size={36}/>
                <h1>Password updated</h1>
                <p>Your new password is ready to use.</p>
                <Link className="auth-action btn-jet" to="/dashboard" replace>Go to dashboard <ArrowRight size={18}/></Link>
            </div>
        );
        if (reset && (!owner || owner !== session?.user.id)) return (
            <div className="space-y-5" role="alert">
                <CircleAlert className="text-warning" size={34}/>
                <h1>This link is unavailable</h1>
                <p>It may have expired or already been used. Request a fresh link and open the most recent email.</p>
                <Link className="auth-action btn-jet" to="/forgot-password" replace>Request another link <ArrowRight size={18}/></Link>
            </div>
        );
        if (request) return <EmailRequest {...request} onChange={() => setRequest(undefined)}/>;
        return (
            <>
                {deleted && <div role="status" className="mb-6 rounded-xl p-4 text-sm bg-accent/10">
                    <strong className="text-accent">Account deleted.</strong>
                    {location.state?.cleanupPending && <p>Some files or cache entries could not be removed. Contact the site owner.</p>} Your old sign-in no longer works. <Link to="/signup" className="auth-link">Create a new account</Link> to start over.
                </div>}
                {expired && <div role="alert" className="mb-6 text-warning">This confirmation link is invalid or expired. Try signing in to request another if needed.</div>}
                <h1>{title}</h1>
                <p className="mt-3">{description}</p>
                <form onSubmit={submit} className="space-y-5 mt-8 text-sm font-medium">
                    {!reset && <div>
                        <label htmlFor="email" className="block mb-2">Email address</label>
                        <div className="field">
                            <Mail size={17}/>
                            <input id="email" type="email" name="email" placeholder="you@example.com" required autoComplete="email"/>
                        </div>
                    </div>}
                    {mode !== 'forgot' && <PasswordField login={login}/>}
                    {reset && <PasswordField confirm/>}
                    {error && <div role="alert" className="flex gap-2 rounded-xl bg-error/10 border border-error/30 p-3 text-error">
                        <CircleAlert className="shrink-0" size={18}/>{error}
                    </div>}
                    <button className="auth-action btn-jet" type="submit" disabled={busy}>
                        {busy ? <><Loader2 className="animate-spin" size={18}/> Please wait…</> : <>{action}<ArrowRight size={18}/></>}
                    </button>
                </form>
            </>
        );
    }

    return (
        <main className="auth-page">
            <aside className="auth-art">
                <Brand/>
                <div className="mt-auto mb-auto pt-8">
                    <div className="eyebrow">CSV analysis</div>
                    <h2>Find the story<br/>in your <em>rows.</em></h2>
                </div>
                <div className="auth-plot"><Contours/></div>
            </aside>
            <div className="auth-main">
                <div className="lg:hidden mb-12"><Brand/></div>
                <section className="auth-form">
                    {content()}
                    {!updated && !request && !(reset && owner && owner === session?.user.id) && <div className="mt-8 pt-6 border-t border-border text-sm text-text-secondary">
                        {login ? <>New to JetContext? <Link className="auth-link" to="/signup">Create an account</Link></>
                            : <Link className="auth-link inline-flex items-center gap-2" to="/login"><ArrowLeft size={16}/>Back to sign in</Link>}
                    </div>}
                </section>
            </div>
        </main>
    );
}
