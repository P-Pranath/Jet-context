import { ArrowRight, FileSpreadsheet, Table2, ChartNoAxesColumn, MessagesSquare } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Brand, Contours } from '../components/Brand';
import { useAuth } from '../hooks/useAuth';

const returns = [
    { product: 'Monitors', amount: 4800, count: 16 },
    { product: 'Headphones', amount: 2400, count: 48 },
    { product: 'Keyboards', amount: 1200, count: 24 },
];

function Example() {
    const [metric, setMetric] = useState<'amount' | 'count'>('amount');
    const rows = [...returns].sort((a, b) => b[metric] - a[metric]);
    const amount = metric === 'amount';
    return (
        <section aria-label="Interactive example" className="demo relative p-5 sm:p-8">
            <div className="flex items-center gap-2 text-sm border-b border-border pb-5">
                <FileSpreadsheet className="text-accent" size={19}/> returns.csv
                <span className="ml-auto text-xs text-text-muted">Example data</span>
            </div>
            <div className="mt-6 flex gap-2 text-sm">
                {(['amount', 'count'] as const).map(key => (
                    <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}
                        className="px-3 py-2 rounded-full border border-border-hover aria-pressed:border-info aria-pressed:text-info aria-pressed:bg-info/10">
                        {key === 'amount' ? 'Refund value' : 'Return count'}
                    </button>
                ))}
            </div>
            <div aria-live="polite">
                <h2 className="text-xl font-semibold tracking-tight my-6">{amount ? 'Which product cost the most in refunds?' : 'Which product was returned most often?'}</h2>
                <ul className="space-y-5">
                    {rows.map((row, i) => (
                        <li key={row.product} className="text-sm">
                            <div className="flex justify-between mb-2">{row.product}
                                <strong className="font-mono">{amount ? '$' : ''}{row[metric].toLocaleString('en-US')}</strong>
                            </div>
                            <div className="h-2.5 rounded-full bg-white/10">
                                <div className={`h-full rounded-full transition-[width] duration-500 ${i ? 'bg-info' : 'bg-accent'}`}
                                    style={{ width: (100 * row[metric] / rows[0][metric]) + '%' }}/>
                            </div>
                        </li>
                    ))}
                </ul>
                <p className="mt-7 text-text-secondary text-sm leading-relaxed">
                    {amount ? 'Monitor refunds cost twice as much as headphone refunds.' : 'Headphones accounted for 48 of the 88 returns.'}
                </p>
            </div>
        </section>
    );
}

export default function LandingPage() {
    const { session } = useAuth();
    if (session) return <Navigate to="/dashboard" replace/>;
    return (
        <main className="mx-auto max-w-7xl px-5 sm:px-10">
            <nav className="flex items-center justify-between gap-3 h-20 border-b border-border">
                <Brand/>
                <div className="flex items-center gap-6 text-sm font-semibold">
                    <Link to="/login" className="hover:text-accent">Sign in</Link>
                    <Link to="/signup" className="hidden sm:block btn-jet px-5 py-2.5 rounded-xl">Get started</Link>
                </div>
            </nav>
            <div className="hero grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center py-14 lg:py-24">
                <section>
                    <div className="eyebrow mb-6">CSV analysis in plain English</div>
                    <h1>Ask your data.<br/><em>See why.</em></h1>
                    <p className="mt-6 text-lg leading-relaxed text-text-secondary max-w-md">Upload a CSV, explore its columns and ask a question. JetContext runs calculations with DuckDB and explains the results in chat.</p>
                    <Link to="/signup" className="inline-flex items-center gap-3 btn-jet px-6 py-3.5 mt-8 rounded-xl">Start exploring <ArrowRight size={18}/></Link>
                </section>
                <div className="relative">
                    <div className="absolute -inset-y-8 -inset-x-4 sm:-inset-x-10 opacity-60"><Contours/></div>
                    <Example/>
                </div>
            </div>
            <section className="grid gap-8 md:grid-cols-3 py-10 border-t border-border">
                {[
                    { Icon: Table2, title: 'Inspect the file', text: 'Check column types, missing values and sample rows in the Data Passport.' },
                    { Icon: ChartNoAxesColumn, title: 'Compare the numbers', text: 'Ask for totals, rankings or averages across your CSV.' },
                    { Icon: MessagesSquare, title: 'Revisit your answers', text: 'Open a saved dataset to pick up the conversation.' },
                ].map(({ Icon, title, text }) => <div key={title}>
                    <Icon className="text-info mb-4" size={23}/>
                    <h2 className="font-semibold">{title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-text-secondary">{text}</p>
                </div>)}
            </section>
        </main>
    );
}
