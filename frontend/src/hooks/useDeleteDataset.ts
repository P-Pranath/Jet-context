import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/axios';

export function useDeleteDataset() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (datasetId: string) => {
            const res = await api.delete(`/api/datasets/${datasetId}`);
            return res.data;
        },
        onSuccess: () => {
            // Refresh the datasets list
            queryClient.invalidateQueries({ queryKey: ['datasets'] });
        },
    });
}
