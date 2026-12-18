import { useProfile, type ColumnMeta } from '../hooks/useProfile';
import { Loader2, Database, Hash, Type, BarChart3 } from 'lucide-react';

function StatBadge({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="flex flex-col items-center px-3 py-2 rounded-lg bg-bg-tertiary/50">
            <span className="text-xs text-text-muted">{label}</span>
            <span className="text-sm font-mono font-medium text-text-primary">{value}</span>
        </div>
    );
}

function ColumnCard({ col }: { col: ColumnMeta }) {
    const isNumeric = col.mean !== undefined && col.mean !== null;
    return (
        <div className="p-3 rounded-xl bg-bg-tertiary/40 border border-border/50 space-y-2">
            <div className="flex items-center gap-2">
                {isNumeric ? (
                    <Hash className="w-3.5 h-3.5 text-info" />
                ) : (
                    <Type className="w-3.5 h-3.5 text-warning" />
                )}
                <span className="text-xs font-medium truncate">{col.name}</span>
                <span className="ml-auto text-[10px] text-text-muted font-mono">{col.dtype}</span>
            </div>
            {isNumeric ? (
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <div className="text-center">
                        <span className="text-text-muted block">min</span>
                        <span className="font-mono">{col.min?.toLocaleString()}</span>
                    </div>
                    <div className="text-center">
                        <span className="text-text-muted block">mean</span>
                        <span className="font-mono">{col.mean?.toFixed(1)}</span>
                    </div>
                    <div className="text-center">
                        <span className="text-text-muted block">max</span>
                        <span className="font-mono">{col.max?.toLocaleString()}</span>
                    </div>
                </div>
            ) : col.top_values?.length ? (
                <div className="flex flex-wrap gap-1">
                    {col.top_values.slice(0, 3).map((v, i) => (
                        <span key={i} className="px-1.5 py-0.5 rounded bg-bg-hover text-[10px] text-text-secondary truncate max-w-[80px]">
                            {String(v)}
                        </span>
                    ))}
                </div>
            ) : null}
            {col.null_pct > 0 && (
                <div className="text-[10px] text-error/70">{col.null_pct}% missing</div>
            )}
        </div>
    );
}

export default function DataPassport({ datasetId }: { datasetId: string }) {
    const { data: profile, isLoading } = useProfile(datasetId);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="w-5 h-5 text-text-muted animate-spin" />
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="text-center py-12 text-text-muted text-sm">
                Profile not available.
            </div>
        );
    }

    return (
        <div className="space-y-5 p-4">
            {/* Header */}
            <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold gradient-text">Data Passport</h3>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 gap-2">
                <StatBadge label="Rows" value={profile.row_count.toLocaleString()} />
                <StatBadge label="Columns" value={profile.column_count} />
            </div>

            {profile.summary && (
                <p className="text-xs text-text-secondary leading-relaxed border-l-2 border-accent/30 pl-3">
                    {profile.summary}
                </p>
            )}

            {/* Column Cards */}
            <div>
                <div className="flex items-center gap-1.5 mb-3">
                    <BarChart3 className="w-3.5 h-3.5 text-text-muted" />
                    <span className="text-xs font-medium text-text-muted">Column Statistics</span>
                </div>
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                    {profile.columns.map((col: ColumnMeta) => (
                        <ColumnCard key={col.name} col={col} />
                    ))}
                </div>
            </div>

            {/* Sample Rows */}
            {profile.sample_rows?.length > 0 && (
                <div>
                    <span className="text-xs font-medium text-text-muted block mb-2">Sample Data</span>
                    <div className="overflow-x-auto rounded-lg border border-border/50">
                        <table className="w-full text-[10px]">
                            <thead>
                                <tr className="bg-bg-tertiary/50">
                                    {Object.keys(profile.sample_rows[0]).map((k) => (
                                        <th key={k} className="px-2 py-1.5 text-left text-text-muted font-medium whitespace-nowrap">
                                            {k}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {profile.sample_rows.slice(0, 5).map((row: Record<string, unknown>, i: number) => (
                                    <tr key={i} className="border-t border-border/30">
                                        {Object.values(row).map((v, j) => (
                                            <td key={j} className="px-2 py-1 text-text-secondary whitespace-nowrap max-w-[100px] truncate">
                                                {String(v ?? '—')}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
