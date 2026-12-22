import { useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { useDatasets } from '../hooks/useDatasets';
import { useDeleteDataset } from '../hooks/useDeleteDataset';
import { formatBytes, formatDate } from '../lib/utils';
import { FileSpreadsheet, MessageSquare, Loader2, Trash2, AlertTriangle } from 'lucide-react';

export default function DatasetTable() {
    const { data, isLoading, error, refetch } = useDatasets();
    const deleteDataset = useDeleteDataset();
    const navigate = useNavigate();
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    const handleDelete = async (id: string) => {
        try {
            await deleteDataset.mutateAsync(id);
        } catch {
            toast.error('Could not delete the dataset. Please retry.');
        } finally {
            setConfirmDeleteId(null);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="flex items-center gap-3 text-text-muted">
                    <Loader2 className="w-5 h-5 animate-spin text-accent" />
                    <span className="text-sm">Loading datasets...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="text-center py-12 text-text-muted text-sm glass rounded-xl p-6">
                Failed to load datasets. <button className="text-accent underline" onClick={() => refetch()}>Retry</button>
            </div>
        );
    }

    if (!data?.datasets?.length) {
        return (
            <div className="text-center py-16 space-y-4 glass rounded-2xl p-8">
                <div className="animate-float inline-block">
                    <FileSpreadsheet className="w-14 h-14 text-accent/40 mx-auto" />
                </div>
                <p className="text-text-muted text-sm">No datasets yet. Upload a CSV to get started.</p>
            </div>
        );
    }

    return (
        <>
            {/* Delete Confirmation Modal */}
            {confirmDeleteId && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                    style={{ animation: 'fadeIn 0.2s ease' }}>
                    <div className="glass rounded-2xl p-6 max-w-sm w-full mx-4 space-y-4"
                        style={{ animation: 'scaleIn 0.2s ease' }}>
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-error/15 flex items-center justify-center shrink-0">
                                <AlertTriangle className="w-5 h-5 text-error" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-text-primary">Delete Dataset?</h3>
                                <p className="text-sm text-text-secondary mt-1">
                                    This will permanently remove the dataset, its profile, and all cached data. This cannot be undone.
                                </p>
                            </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                            <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-4 py-2 rounded-xl text-sm text-text-secondary hover:bg-bg-hover transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => handleDelete(confirmDeleteId)}
                                disabled={deleteDataset.isPending}
                                className="px-4 py-2 rounded-xl text-sm bg-error/15 text-error hover:bg-error/25 transition-all font-medium disabled:opacity-50 flex items-center gap-2"
                            >
                                {deleteDataset.isPending ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                )}
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Dataset Table */}
            <div className="overflow-x-auto rounded-2xl border border-border glass">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="bg-bg-tertiary/30">
                            <th className="text-left px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Filename</th>
                            <th className="hidden md:table-cell text-right px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Rows</th>
                            <th className="hidden md:table-cell text-right px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Columns</th>
                            <th className="hidden md:table-cell text-right px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Size</th>
                            <th className="hidden md:table-cell text-right px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Uploaded</th>
                            <th className="text-center px-5 py-3.5 text-text-muted font-medium text-xs uppercase tracking-wider">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.datasets.map((ds) => (
                            <tr
                                key={ds.id}
                                className="border-t border-border/50 hover:bg-bg-hover/40 transition-all duration-200"
                            >
                                <td className="px-2 sm:px-5 py-3.5">
                                    <div className="flex items-center gap-2.5">
                                        <div className="hidden sm:flex w-8 h-8 rounded-lg bg-accent/10 items-center justify-center">
                                            <FileSpreadsheet className="w-4 h-4 text-accent" />
                                        </div>
                                        <span title={ds.filename} className="font-medium truncate max-w-[26vw] sm:max-w-[200px]">{ds.filename}</span>
                                    </div>
                                </td>
                                <td className="hidden md:table-cell px-5 py-3.5 text-right text-text-secondary font-mono text-xs">
                                    {ds.row_count?.toLocaleString() ?? '—'}
                                </td>
                                <td className="hidden md:table-cell px-5 py-3.5 text-right text-text-secondary font-mono text-xs">
                                    {ds.column_count ?? '—'}
                                </td>
                                <td className="hidden md:table-cell px-5 py-3.5 text-right text-text-secondary text-xs">
                                    {formatBytes(ds.file_size_bytes)}
                                </td>
                                <td className="hidden md:table-cell px-5 py-3.5 text-right text-text-muted text-xs">
                                    {formatDate(ds.created_at)}
                                </td>
                                <td className="px-2 sm:px-5 py-3.5">
                                    <div className="flex items-center justify-center gap-2">
                                        <button
                                            onClick={() => navigate(`/chat/${ds.id}`)}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg btn-jet text-xs"
                                        >
                                            <MessageSquare className="w-3.5 h-3.5" />
                                            Chat
                                        </button>
                                        <button
                                            onClick={() => setConfirmDeleteId(ds.id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-danger text-xs"
                                            title="Delete dataset"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}
