import { User, Zap } from 'lucide-react';
import { cn } from '../lib/utils';
import ThinkingAccordion from './ThinkingAccordion';

interface Props {
    role: 'user' | 'assistant';
    content: string;
    thinking?: string[];
    thinkingDone?: boolean;
    tokens?: { prompt: number; completion: number; total: number };
    source?: string;
}

export default function ChatMessage({ role, content, thinking, thinkingDone, tokens, source }: Props) {
    const isUser = role === 'user';
    const hasThinking = !isUser && thinking && thinking.length > 0;
    // Only show thinking accordion if it's done (response complete) — not while still streaming
    const showThinking = hasThinking && thinkingDone;

    return (
        <div
            className={cn(
                'flex gap-3 max-w-3xl',
                isUser ? 'ml-auto flex-row-reverse' : ''
            )}
            style={{ animation: 'fadeIn 0.3s ease' }}
        >
            {/* Avatar */}
            <div
                className={cn(
                    'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                    isUser ? 'bg-accent/20' : 'bg-success/15'
                )}
            >
                {isUser ? (
                    <User className="w-4 h-4 text-accent" />
                ) : (
                    <Zap className="w-4 h-4 text-success" />
                )}
            </div>

            {/* Content */}
            <div className={cn('min-w-0 flex-1 space-y-1', isUser ? 'text-right' : '')}>
                <div
                    className={cn(
                        'inline-block px-4 py-3 rounded-2xl text-sm leading-relaxed max-w-full',
                        isUser
                            ? 'bg-accent/15 text-text-primary rounded-tr-md'
                            : 'bg-bg-card border border-border text-text-primary rounded-tl-md'
                    )}
                >
                    {/* Thinking steps — shown only after response is complete */}
                    {showThinking && (
                        <ThinkingAccordion steps={thinking!} />
                    )}

                    {/* Main content */}
                    <div className="whitespace-pre-wrap wrap-anywhere">
                        {content || (
                            <span className="inline-flex gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: '0ms' }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: '150ms' }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: '300ms' }} />
                            </span>
                        )}
                    </div>
                </div>

                {/* Token metadata */}
                {!isUser && tokens && tokens.total > 0 && (
                    <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                        <span>{tokens.total.toLocaleString()} tokens</span>
                        {source === 'cache' && (
                            <span className="px-1.5 py-0.5 rounded bg-success/10 text-success text-[11px] font-medium">
                                CACHED
                            </span>
                        )}
                        {source === 'history' && (
                            <span className="px-1.5 py-0.5 rounded bg-accent/10 text-accent text-[11px] font-medium">
                                HISTORY
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
