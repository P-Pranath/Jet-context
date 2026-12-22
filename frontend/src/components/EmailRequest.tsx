import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { authProblem } from '../lib/authFlow';

interface Props {
    email: string;
    kind: 'pending' | 'unknown' | 'forgot' | 'unconfirmed';
    onChange: () => void;
}

export default function EmailRequest({ email, kind, onChange }: Props) {
    const [busy, setBusy] = useState(false);
    const [retry, setRetry] = useState(kind === 'pending' || kind === 'forgot' ? 60 : 0);
    const [error, setError] = useState('');
    const [requested, setRequested] = useState(false);
    const forgot = kind === 'forgot';

    useEffect(() => {
        if (!retry) return;
        const timer = window.setTimeout(() => setRetry(retry - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [retry]);

    async function resend() {
        if (busy || retry) return;
        setBusy(true);
        setError('');
        setRequested(false);
        try {
            const origin = window.location.origin;
            const result = forgot
                ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: origin + '/reset-password' })
                : await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: origin + '/login' } });
            if (result.error) throw result.error;
            setRequested(true);
            setRetry(60);
        } catch (err) {
            setError(authProblem(err).text);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-5">
            <Mail className="text-accent" size={34}/>
            <h1>{kind === 'unknown' ? 'Next steps' : forgot ? 'Check your inbox' : 'Confirm your email'}</h1>
            <p className="wrap-anywhere">
                {forgot ? 'If you have an account, check ' : 'If confirmation is required, check '}
                <strong className="text-text-primary">{email}</strong>
                {forgot ? ' for a reset link.' : ' for a signup link.'}
            </p>
            {kind === 'unconfirmed' && <button className="auth-link" onClick={onChange}>Back to sign in</button>}
            {!forgot && kind !== 'unconfirmed' && <p className="text-sm">Already registered? <Link className="auth-link" to="/login">Sign in</Link> or <Link className="auth-link" to="/forgot-password">reset your password</Link>. Confirmed accounts won’t get a new signup link.</p>}
            <p className="text-sm">Check spam and use the latest link. If nothing arrives after a retry, contact the site owner.</p>
            {requested && <p role="status">Request accepted. Delivery can’t be verified here.</p>}
            {error && <div className="text-error text-sm" role="alert">{error}</div>}
            <button className="auth-action btn-jet" disabled={busy || retry > 0} onClick={resend}>
                {busy ? 'Requesting…' : forgot ? 'Resend reset link' : 'Resend confirmation'}
                {retry > 0 && <span>({retry}s)</span>}
            </button>
            {kind !== 'unconfirmed' && <button disabled={busy} className="auth-link" onClick={onChange}>Use a different email</button>}
            {forgot && <Link className="auth-link block" to="/login">Back to sign in</Link>}
        </div>
    );
}
