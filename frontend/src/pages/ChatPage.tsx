import { useParams, Link } from 'react-router-dom';
import DataPassport from '../components/DataPassport';
import ChatWindow from '../components/ChatWindow';
import { ArrowLeft, Database } from 'lucide-react';
import { useDatasets } from '../hooks/useDatasets';

export default function ChatPage() {
    const { datasetId } = useParams<{ datasetId: string }>();
    const { data } = useDatasets();

    // Find the dataset name from the list
    const dataset = data?.datasets?.find((d) => d.id === datasetId);
    const displayName = dataset?.filename?.replace(/\.csv$/i, '') || 'Dataset';

    if (!datasetId) {
        return (
            <div className="flex items-center justify-center h-screen text-text-muted">
                Dataset not found
            </div>
        );
    }

    return (
        <div className="flex flex-col h-screen">
            {/* Top bar */}
            <div className="flex items-center gap-3 px-5 h-14 border-b border-border bg-bg-secondary/50 shrink-0">
                <Link
                    to="/dashboard"
                    className="flex items-center gap-1.5 text-text-muted hover:text-text-primary transition-colors text-sm"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back
                </Link>
                <div className="h-5 w-px bg-border" />
                <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-accent/60" />
                    <span className="text-sm font-medium gradient-text">{displayName}</span>
                </div>
                {dataset && (
                    <span className="text-[11px] text-text-muted ml-auto">
                        {dataset.row_count?.toLocaleString()} rows · {dataset.column_count} cols
                    </span>
                )}
            </div>

            {/* Split: Data Passport + Chat */}
            <div className="flex flex-1 overflow-hidden">
                {/* Left Panel: Data Passport */}
                <div className="w-80 border-r border-border bg-bg-secondary/30 overflow-y-auto shrink-0 hidden lg:block">
                    <DataPassport datasetId={datasetId} />
                </div>

                {/* Right Panel: Chat */}
                <div className="flex-1 flex flex-col">
                    <ChatWindow datasetId={datasetId} />
                </div>
            </div>
        </div>
    );
}
