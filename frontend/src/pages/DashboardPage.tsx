import UploadZone from '../components/UploadZone';
import DatasetTable from '../components/DatasetTable';
import { Rocket } from 'lucide-react';

export default function DashboardPage() {
    return (
        <div className="max-w-5xl mx-auto p-8 space-y-10">
            {/* Header */}
            <div className="space-y-2" style={{ animation: 'fadeIn 0.5s ease' }}>
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center animate-glow-pulse">
                        <Rocket className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold gradient-text">Dashboard</h1>
                        <p className="text-sm text-text-secondary">
                            Upload a CSV and ask questions in plain English.
                        </p>
                    </div>
                </div>
            </div>

            {/* Upload */}
            <section style={{ animation: 'fadeIn 0.5s ease 0.1s both' }}>
                <h2 className="text-xs font-semibold text-text-muted mb-3 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                    Upload Dataset
                </h2>
                <UploadZone />
            </section>

            {/* Datasets */}
            <section style={{ animation: 'fadeIn 0.5s ease 0.2s both' }}>
                <h2 className="text-xs font-semibold text-text-muted mb-3 uppercase tracking-widest flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-info animate-pulse" />
                    Your Datasets
                </h2>
                <DatasetTable />
            </section>
        </div>
    );
}
