import { useState } from 'react';
import { ChevronDown, ChevronRight, Brain } from 'lucide-react';

interface Props {
    steps: string[];
}

export default function ThinkingAccordion({ steps }: Props) {
    const [open, setOpen] = useState(false);

    if (!steps.length) return null;

    return (
        <button
            onClick={() => setOpen(!open)}
            className="w-full text-left mb-2"
        >
            <div className="flex items-center gap-2 py-1.5 px-3 rounded-lg bg-accent/5 border border-accent/10 hover:border-accent/20 transition-colors">
                <Brain className="w-3.5 h-3.5 text-accent/70" />
                <span className="text-[11px] text-accent/70 font-medium">Thought Process</span>
                {open ? (
                    <ChevronDown className="w-3 h-3 text-accent/50 ml-auto" />
                ) : (
                    <ChevronRight className="w-3 h-3 text-accent/50 ml-auto" />
                )}
            </div>
            {open && (
                <div className="mt-1.5 pl-5 space-y-1">
                    {steps.map((step, i) => (
                        <div key={i} className="flex items-center gap-2 text-[11px] text-text-muted">
                            <span className="w-1 h-1 rounded-full bg-accent/40 shrink-0" />
                            <span>{step}</span>
                        </div>
                    ))}
                </div>
            )}
        </button>
    );
}
