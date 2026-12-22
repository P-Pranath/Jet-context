import type { AuthResponse } from '@supabase/supabase-js';

export type NextStep = 'signed-in' | 'pending' | 'unknown';

export function signupStep({ data, error }: AuthResponse): NextStep {
    if (error) throw error;
    if (data.session) return 'signed-in';
    if (!data.user?.id) throw new Error('Signup could not be verified. Please try again.');
    // An obfuscated response can look like a signup. It is not evidence of mail delivery.
    if (data.user.identities?.length === 0 || data.user.email_confirmed_at) return 'unknown';
    return data.user.confirmation_sent_at ? 'pending' : 'unknown';
}

export function authProblem(error: unknown) {
    const { code, status, message } = (error ?? {}) as { code?: string; status?: number; message?: string };
    if (code === 'email_not_confirmed' || message === 'Email not confirmed') {
        return { resend: true, text: 'Confirm your email before signing in.' };
    }
    if (code === 'invalid_credentials' || message === 'Invalid login credentials') {
        return { text: 'We couldn’t sign you in. Check your email and password. If you deleted your account, create a new one.' };
    }
    if (code === 'email_exists' || code === 'user_already_exists' || message === 'User already registered') {
        return { text: 'Try signing in or resetting your password. If you still need to confirm your email, request another link.', resend: true };
    }
    if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
        return { text: 'Too many requests. Wait before trying again, or use the latest email in your inbox.' };
    }
    if (code === 'email_address_not_authorized' || /not authorized to send emails/i.test(message ?? '')) {
        return { text: 'Email delivery is restricted for this address. Contact the site owner to enable delivery.' };
    }
    if (code === 'signup_disabled' || code === 'email_provider_disabled') {
        return { text: 'Email registration is currently disabled. Contact the site owner.' };
    }
    if (status && status >= 500) return { text: 'The sign-in service could not complete this request. Please try again later.' };
    return { text: message || 'The request failed. Please try again.' };
}
