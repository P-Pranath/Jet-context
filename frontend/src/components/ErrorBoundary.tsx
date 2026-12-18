import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error:', error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center bg-[#0a0a0f] text-white p-8">
                    <div className="max-w-md w-full p-6 bg-[#161622] border border-red-500/30 rounded-xl space-y-4">
                        <h2 className="text-xl font-bold text-red-500">Something went wrong</h2>
                        <p className="text-sm text-gray-400">
                            An error occurred while rendering the application.
                        </p>
                        <div className="p-4 bg-black/50 rounded-lg overflow-auto max-h-48 text-xs font-mono text-red-300">
                            {this.state.error?.message}
                        </div>
                        <button
                            onClick={() => window.location.reload()}
                            className="w-full py-2 bg-[#1e1e30] hover:bg-[#2a2a3d] rounded-lg text-sm font-medium transition-colors"
                        >
                            Reload Page
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
