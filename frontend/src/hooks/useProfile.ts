import { useQuery } from '@tanstack/react-query';
import api from '../lib/axios';

export interface ColumnMeta {
    name: string;
    dtype: string;
    null_count: number;
    null_pct: number;
    unique_count: number;
    mean?: number;
    std?: number;
    min?: number;
    max?: number;
    top_values?: (string | number)[];
}

interface ProfileResponse {
    dataset_id: string;
    row_count: number;
    column_count: number;
    columns: ColumnMeta[];
    sample_rows: Record<string, unknown>[];
    summary?: string;
}

export function useProfile(datasetId: string) {
    return useQuery<ProfileResponse>({
        queryKey: ['profile', datasetId],
        queryFn: async () => {
            const res = await api.get(`/api/datasets/${datasetId}/profile`);
            return res.data;
        },
        enabled: !!datasetId,
    });
}
