import UploadZone from '../components/UploadZone';
import DatasetTable from '../components/DatasetTable';
import { useDatasets } from '../hooks/useDatasets';

export default function DashboardPage() {
    const { data } = useDatasets();
    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-8 lg:p-12 space-y-8">
            <header className="pt-3">
                <div className="eyebrow mb-3">Workspace</div>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Your datasets</h1>
                <p className="text-text-secondary text-sm mt-2 leading-relaxed">Upload a CSV to start a chat or reopen a saved dataset.</p>
            </header>
            <UploadZone/>
            <section>
                <h2 className="font-semibold mb-4 flex items-center gap-3">
                    Library
                    {data && <span className="rounded-md bg-bg-tertiary text-text-secondary text-xs py-1 px-2">{data.total ?? data.datasets.length}</span>}
                </h2>
                <DatasetTable/>
            </section>
        </div>
    );
}
