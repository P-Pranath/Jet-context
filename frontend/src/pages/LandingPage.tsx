import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
    Rocket,
    Zap,
    Database,
    Brain,
    Shield,
    ArrowRight,
    BarChart3,
    Clock,
    Target,
    ChevronDown,
} from 'lucide-react';
import { useEffect, useRef } from 'react';

export default function LandingPage() {
    const navigate = useNavigate();
    const { session } = useAuth();
    const featuresRef = useRef<HTMLDivElement>(null);

    // If already logged in, redirect to dashboard
    useEffect(() => {
        if (session) navigate('/dashboard', { replace: true });
    }, [session, navigate]);

    const scrollToFeatures = () => {
        featuresRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    return (
        <div className="min-h-screen bg-bg-primary text-text-primary overflow-x-hidden">
            {/* ═══════════════ NAV BAR ═══════════════ */}
            <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-border/50">
                <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-accent/15 flex items-center justify-center">
                            <Rocket className="w-4 h-4 text-accent" />
                        </div>
                        <span className="text-lg font-bold gradient-text tracking-tight">JetContext</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => navigate('/login')}
                            className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors"
                        >
                            Sign In
                        </button>
                        <button
                            onClick={() => navigate('/login')}
                            className="px-5 py-2 rounded-xl btn-jet text-sm"
                        >
                            Get Started
                        </button>
                    </div>
                </div>
            </nav>

            {/* ═══════════════ HERO ═══════════════ */}
            <section className="relative min-h-screen flex items-center justify-center px-6 pt-16">
                {/* Background FX */}
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-accent/5 rounded-full blur-[180px] animate-pulse-slow" />
                    <div className="absolute bottom-1/4 left-1/4 w-[500px] h-[500px] bg-accent-secondary/3 rounded-full blur-[150px] animate-pulse-slow" style={{ animationDelay: '2s' }} />
                    <div className="absolute top-1/2 right-1/4 w-[300px] h-[300px] bg-info/4 rounded-full blur-[120px] animate-pulse-slow" style={{ animationDelay: '4s' }} />
                    {/* Grid pattern */}
                    <div className="absolute inset-0 opacity-[0.03]"
                        style={{ backgroundImage: 'radial-gradient(circle, #00d4aa 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
                </div>

                <div className="relative max-w-4xl mx-auto text-center space-y-8">
                    {/* Badge */}
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass text-xs font-medium text-accent"
                        style={{ animation: 'fadeIn 0.6s ease' }}>
                        <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                        Real-Time Data Intelligence Engine
                    </div>

                    {/* Headline */}
                    <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.1] tracking-tight"
                        style={{ animation: 'fadeIn 0.8s ease 0.1s both' }}>
                        <span className="gradient-text">Ask your CSV</span>
                        <br />
                        <span className="text-text-primary">a question.</span>
                        <br />
                        <span className="text-text-secondary text-3xl sm:text-4xl lg:text-5xl font-bold">In plain English.</span>
                    </h1>

                    {/* Sub-headline */}
                    <p className="text-lg sm:text-xl text-text-secondary max-w-2xl mx-auto leading-relaxed"
                        style={{ animation: 'fadeIn 0.8s ease 0.3s both' }}>
                        Upload a file and ask <strong className="text-accent">“Which product cost us the most in refunds?”</strong>
                        JetContext can turn your question into SQL, run it against your data,
                        and explain the result in chat.
                    </p>

                    {/* CTA Buttons */}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4"
                        style={{ animation: 'fadeIn 0.8s ease 0.5s both' }}>
                        <button
                            onClick={() => navigate('/login')}
                            className="group px-8 py-3.5 rounded-xl btn-jet text-base flex items-center gap-2"
                        >
                            Start for Free
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </button>
                        <button
                            onClick={scrollToFeatures}
                            className="px-6 py-3 rounded-xl glass text-text-secondary hover:text-text-primary transition-all text-sm font-medium hover:border-border-hover"
                        >
                            See How It Works
                        </button>
                    </div>

                    {/* Stats Bar */}
                    <div className="flex flex-wrap items-center justify-center gap-8 pt-8"
                        style={{ animation: 'fadeIn 0.8s ease 0.7s both' }}>
                        {[
                            { value: 'DuckDB', label: 'SQL queries', icon: Target },
                            { value: 'Live', label: 'Response streaming', icon: Clock },
                            { value: 'Polars', label: 'Data profiling', icon: BarChart3 },
                        ].map((stat) => (
                            <div key={stat.label} className="flex items-center gap-3 text-center">
                                <div className="w-10 h-10 rounded-xl bg-accent/8 flex items-center justify-center">
                                    <stat.icon className="w-4.5 h-4.5 text-accent" />
                                </div>
                                <div className="text-left">
                                    <div className="text-xl font-bold text-text-primary">{stat.value}</div>
                                    <div className="text-xs text-text-muted">{stat.label}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Scroll indicator */}
                <button onClick={scrollToFeatures}
                    className="absolute bottom-8 left-1/2 -translate-x-1/2 text-text-muted hover:text-accent transition-colors animate-float">
                    <ChevronDown className="w-6 h-6" />
                </button>
            </section>

            {/* ═══════════════ HOW IT WORKS ═══════════════ */}
            <section ref={featuresRef} className="py-24 px-6">
                <div className="max-w-6xl mx-auto space-y-16">
                    <div className="text-center space-y-4">
                        <h2 className="text-3xl sm:text-4xl font-bold">
                            <span className="gradient-text">Compute First.</span> Explain Second.
                        </h2>
                        <p className="text-text-secondary max-w-xl mx-auto">
                            From a raw CSV to a conversation about your data
                            in three steps.
                        </p>
                    </div>

                    {/* Pipeline Steps */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[
                            {
                                step: '01',
                                icon: Database,
                                title: 'Upload a CSV',
                                desc: 'Polars profiles your file. Open the Data Passport to inspect column types, ranges and missing values.',
                                color: 'text-accent',
                                bg: 'bg-accent/8',
                            },
                            {
                                step: '02',
                                icon: Brain,
                                title: 'Ask a Question',
                                desc: 'JetContext uses your column names and sample values to translate a question into a SQL query for DuckDB.',
                                color: 'text-info',
                                bg: 'bg-info/8',
                            },
                            {
                                step: '03',
                                icon: Zap,
                                title: 'Read the Answer',
                                desc: 'JetContext uses query results or relevant rows to explain the answer as it streams into chat.',
                                color: 'text-warning',
                                bg: 'bg-warning/8',
                            },
                        ].map((item, idx) => (
                            <div
                                key={item.step}
                                className="glass rounded-2xl p-8 space-y-4 card-hover relative overflow-hidden"
                                style={{ animation: `fadeIn 0.6s ease ${0.2 + idx * 0.15}s both` }}
                            >
                                {/* Step number watermark */}
                                <div className="absolute top-4 right-4 text-5xl font-black text-text-muted/10">{item.step}</div>
                                <div className={`w-12 h-12 rounded-xl ${item.bg} flex items-center justify-center`}>
                                    <item.icon className={`w-6 h-6 ${item.color}`} />
                                </div>
                                <h3 className="text-lg font-semibold text-text-primary">{item.title}</h3>
                                <p className="text-sm text-text-secondary leading-relaxed">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ═══════════════ USP FEATURES ═══════════════ */}
            <section className="py-24 px-6 border-t border-border/30">
                <div className="max-w-6xl mx-auto space-y-16">
                    <div className="text-center space-y-4">
                        <h2 className="text-3xl sm:text-4xl font-bold text-text-primary">
                            What Makes JetContext <span className="gradient-text">Different</span>
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {[
                            {
                                icon: Target,
                                title: 'Full Dataset Queries',
                                desc: 'DuckDB can count, filter and group rows across the entire CSV, even when only a few rows fit in a prompt.',
                            },
                            {
                                icon: Zap,
                                title: 'Data Passport',
                                desc: 'Spot missing values and check the minimum, mean and maximum for numeric columns before asking a question.',
                            },
                            {
                                icon: Database,
                                title: 'Redis Optimization Layer',
                                desc: 'Redis caches profiles and previous answers so repeated questions can skip work.',
                            },
                            {
                                icon: Brain,
                                title: 'Compute-First Architecture',
                                desc: 'For calculations, JetContext first tries to run SQL and passes the result to the language model for explanation.',
                            },
                            {
                                icon: Shield,
                                title: 'SQL Checks',
                                desc: 'JetContext checks that generated queries start with SELECT and rejects operations such as DROP and DELETE.',
                            },
                            {
                                icon: BarChart3,
                                title: 'Focused Prompts',
                                desc: 'Relevant columns, dataset statistics and search results help keep the prompt within a token budget.',
                            },
                        ].map((feature, idx) => (
                            <div
                                key={feature.title}
                                className="group glass rounded-2xl p-6 space-y-3 card-hover"
                                style={{ animation: `fadeIn 0.5s ease ${0.1 + idx * 0.08}s both` }}
                            >
                                <div className="w-10 h-10 rounded-xl bg-accent/8 flex items-center justify-center group-hover:bg-accent/15 transition-colors">
                                    <feature.icon className="w-5 h-5 text-accent" />
                                </div>
                                <h3 className="text-base font-semibold text-text-primary">{feature.title}</h3>
                                <p className="text-sm text-text-secondary leading-relaxed">{feature.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ═══════════════ CTA SECTION ═══════════════ */}
            <section className="py-24 px-6">
                <div className="max-w-3xl mx-auto text-center space-y-8">
                    <div className="relative inline-block">
                        <div className="absolute inset-0 bg-accent/10 rounded-full blur-3xl animate-pulse-slow" />
                        <div className="relative w-20 h-20 rounded-2xl bg-accent/12 flex items-center justify-center mx-auto glow-accent animate-float">
                            <Rocket className="w-10 h-10 text-accent" />
                        </div>
                    </div>
                    <h2 className="text-3xl sm:text-4xl font-bold">
                        Ready to <span className="gradient-text">explore your data</span>?
                    </h2>
                    <p className="text-text-secondary max-w-lg mx-auto">
                        Start with a CSV and a question.
                    </p>
                    <button
                        onClick={() => navigate('/login')}
                        className="group px-10 py-4 rounded-xl btn-jet text-base font-semibold inline-flex items-center gap-2"
                    >
                        Launch JetContext
                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>
            </section>

            {/* ═══════════════ FOOTER ═══════════════ */}
            <footer className="border-t border-border/30 py-8 px-6">
                <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <Rocket className="w-4 h-4 text-accent" />
                        <span className="text-sm font-semibold gradient-text">JetContext</span>
                    </div>
                    <p className="text-xs text-text-muted">
                        CSV analysis with Polars and DuckDB
                    </p>
                </div>
            </footer>
        </div>
    );
}
