import { useCallback, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, FileSpreadsheet, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { useUpload } from '../hooks/useUpload';

export default function UploadZone() {
    const { upload, progress, uploading } = useUpload();
    const navigate = useNavigate();
    const [dragOver, setDragOver] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleFile = useCallback((file: File) => {
        if (!file.name.toLowerCase().endsWith('.csv')) {
            return;
        }
        setSelectedFile(file);
    }, []);

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setDragOver(false);
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
        },
        [handleFile]
    );

    const handleSubmit = async () => {
        if (!selectedFile) return;
        const result = await upload(selectedFile);
        if (result) {
            navigate(`/chat/${result.dataset_id}`);
        }
        setSelectedFile(null);
    };

    return (
        <div className="space-y-4">
            <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={cn(
                    'relative flex flex-col items-center justify-center gap-4 p-10 rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-300',
                    dragOver
                        ? 'border-accent bg-accent/5 glow-accent'
                        : 'border-border hover:border-border-hover hover:bg-bg-hover/50'
                )}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFile(f);
                    }}
                />

                <div className={cn(
                    'w-14 h-14 rounded-2xl flex items-center justify-center transition-colors',
                    dragOver ? 'bg-accent/20' : 'bg-bg-tertiary'
                )}>
                    <Upload className={cn('w-6 h-6', dragOver ? 'text-accent' : 'text-text-muted')} />
                </div>

                <div className="text-center">
                    <p className="text-sm font-medium text-text-primary">
                        Drop your CSV here or <span className="text-accent">browse</span>
                    </p>
                    <p className="text-xs text-text-muted mt-1">Up to 500MB · .csv files only</p>
                </div>
            </div>

            {selectedFile && !uploading && (
                <div className="flex items-center justify-between p-4 rounded-xl bg-bg-card border border-border" style={{ animation: 'fadeIn 0.3s ease' }}>
                    <div className="flex items-center gap-3">
                        <FileSpreadsheet className="w-5 h-5 text-success" />
                        <div>
                            <p className="text-sm font-medium truncate max-w-[200px]">{selectedFile.name}</p>
                            <p className="text-xs text-text-muted">
                                {(selectedFile.size / 1024 / 1024).toFixed(1)} MB
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleSubmit}
                            className="px-4 py-2 rounded-xl btn-jet text-sm"
                        >
                            Upload & Analyze
                        </button>
                        <button
                            onClick={() => setSelectedFile(null)}
                            className="p-2 rounded-lg hover:bg-bg-hover text-text-muted hover:text-text-primary transition-colors"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {uploading && (
                <div className="p-4 rounded-xl bg-bg-card border border-border space-y-2" style={{ animation: 'fadeIn 0.3s ease' }}>
                    <div className="flex justify-between text-sm">
                        <span className="text-text-secondary">Uploading & analyzing...</span>
                        <span className="text-accent font-mono">{progress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-bg-tertiary overflow-hidden">
                        <div
                            className="h-full rounded-full bg-gradient-to-r from-accent to-info transition-all duration-300"
                            style={{ width: `${progress}%` }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
