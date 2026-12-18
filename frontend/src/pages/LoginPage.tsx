import { Auth } from '@supabase/auth-ui-react';
import { ThemeSupa } from '@supabase/auth-ui-shared';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { Rocket } from 'lucide-react';

export default function LoginPage() {
    const { session, loading } = useAuth();

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-bg-primary">
                <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (session) {
        return <Navigate to="/dashboard" replace />;
    }

    return (
        <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4">
            {/* Background effects */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[700px] bg-accent/4 rounded-full blur-[150px] animate-pulse-slow" />
                <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-accent-secondary/3 rounded-full blur-[120px] animate-pulse-slow" style={{ animationDelay: '1.5s' }} />
            </div>

            <div className="relative w-full max-w-md space-y-8" style={{ animation: 'fadeIn 0.6s ease' }}>
                {/* Branding */}
                <div className="text-center space-y-4">
                    <div className="inline-flex items-center justify-center w-18 h-18 rounded-2xl bg-accent/12 glow-accent mx-auto animate-float p-4">
                        <Rocket className="w-9 h-9 text-accent" />
                    </div>
                    <div>
                        <h1 className="text-4xl font-extrabold gradient-text tracking-tight">JetContext</h1>
                        <p className="text-text-secondary text-sm mt-2">
                            Real-time data optimization for LLMs
                        </p>
                    </div>
                </div>

                {/* Auth Form */}
                <div className="glass rounded-2xl p-6">
                    <Auth
                        supabaseClient={supabase}
                        appearance={{
                            theme: ThemeSupa,
                            variables: {
                                default: {
                                    colors: {
                                        brand: '#00d4aa',
                                        brandAccent: '#00f0c0',
                                        inputBackground: '#131e2e',
                                        inputText: '#e4eaf2',
                                        inputBorder: '#1c2e44',
                                        inputBorderFocus: '#00d4aa',
                                        inputBorderHover: '#2a4466',
                                        inputPlaceholder: '#4a6580',
                                        messageText: '#e4eaf2',
                                        anchorTextColor: '#00d4aa',
                                        dividerBackground: '#1c2e44',
                                    },
                                    radii: {
                                        borderRadiusButton: '12px',
                                        inputBorderRadius: '12px',
                                    },
                                    space: {
                                        inputPadding: '12px 16px',
                                        buttonPadding: '12px 16px',
                                    },
                                    fonts: {
                                        bodyFontFamily: 'Inter, system-ui, sans-serif',
                                        buttonFontFamily: 'Inter, system-ui, sans-serif',
                                        inputFontFamily: 'Inter, system-ui, sans-serif',
                                    },
                                },
                            },
                            className: {
                                container: 'auth-container',
                                button: '!font-medium',
                            },
                        }}
                        providers={[]}
                        redirectTo={window.location.origin}
                    />
                </div>

                <p className="text-center text-[11px] text-text-muted">
                    JetContext · CSV analysis in plain English
                </p>
            </div>
        </div>
    );
}
