import { useState } from 'react';
import api from '../lib/axios';
import { queryClient } from '../lib/queryClient';
import { toast } from 'sonner';

interface UploadResult {
    dataset_id: string;
    filename: string;
    file_size_bytes: number;
    row_count: number;
    column_count: number;
    status: string;
}

export function useUpload() {
    const [progress, setProgress] = useState(0);
    const [uploading, setUploading] = useState(false);

    const upload = async (file: File): Promise<UploadResult | null> => {
        const formData = new FormData();
        formData.append('file', file);

        setUploading(true);
        setProgress(0);

        try {
            const res = await api.post<UploadResult>('/api/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                onUploadProgress: (e) => {
                    if (e.total) {
                        setProgress(Math.round((e.loaded / e.total) * 100));
                    }
                },
            });

            toast.success(`Uploaded ${res.data.filename} — ${res.data.row_count.toLocaleString()} rows`);
            queryClient.invalidateQueries({ queryKey: ['datasets'] });
            return res.data;
        } catch (err: unknown) {
            const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Upload failed';
            toast.error(msg);
            return null;
        } finally {
            setUploading(false);
        }
    };

    return { upload, progress, uploading };
}
