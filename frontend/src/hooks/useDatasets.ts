import { useQuery } from '@tanstack/react-query';
import api from '../lib/axios';

interface Dataset {
    id: string;
    filename: string;
    file_size_bytes: number;
    row_count: number;
    column_count: number;
    status: string;
    created_at: string;
}

interface DatasetsResponse {
    datasets: Dataset[];
    total: number;
}

export function useDatasets() {
    return useQuery<DatasetsResponse>({
        queryKey: ['datasets'],
        queryFn: async () => {
            const res = await api.get('/api/datasets');
            return res.data;
        },
    });
}
