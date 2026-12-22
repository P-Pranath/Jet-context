import { isAxiosError } from 'axios';
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            retry: (failureCount, error) => {
                if (isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) return false;
                return failureCount < 3;
            },
            refetchOnWindowFocus: false,
        },
    },
});
